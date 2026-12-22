import { useMemo, useRef, useState } from 'react';
import { Plus, Edit3, Trash2, Search, Download, Upload, RotateCcw } from 'lucide-react';
import { useErpStore } from '../store/useErpStore';
import type { AccessLevel, ErpDatabase, ModuleKey } from '../types/erp';
import { formatDateTimeID, formatMinToInputTime, genId, parseTimeToMin } from '../utils/export';
import { Modal, ConfirmDialog } from './Modal';
import { TimeInput } from './TimeInput';

type MasterSection = 'data' | 'rbac' | 'audit' | 'db';

type MasterKey =
  | 'branches'
  | 'roles'
  | 'users'
  | 'serviceCategories'
  | 'services'
  | 'promos'
  | 'membershipTiers'
  | 'vipMembers'
  | 'therapists'
  | 'shifts'
  | 'departments'
  | 'positions'
  | 'employees'
  | 'kpiIndicators'
  | 'taskStatuses'
  | 'payrollComponents'
  | 'accountCategories'
  | 'accountSubcategories'
  | 'accounts'
  | 'accountMappings'
  | 'bankAccounts';

interface FieldSpec {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'time' | 'select' | 'checkbox';
  options?: (db: ErpDatabase) => { value: string; label: string }[];
  required?: boolean;
}

interface MasterConfig {
  key: MasterKey;
  group: string;
  label: string;
  columns: { label: string; render: (row: Record<string, unknown>, db: ErpDatabase) => string }[];
  fields: FieldSpec[];
  defaults: (db: ErpDatabase) => Record<string, unknown>;
}

const MASTER_CONFIGS: MasterConfig[] = [
  {
    key: 'branches',
    group: 'Fondasi',
    label: 'Cabang',
    columns: [
      { label: 'Kode', render: (r) => String(r.code || '') },
      { label: 'Nama', render: (r) => String(r.name || '') },
      { label: 'Alamat', render: (r) => String(r.address || '') },
      { label: 'Telepon / Jam', render: (r) => `${r.phone || '-'} · ${r.openHours || '-'}` },
    ],
    fields: [
      { key: 'code', label: 'Kode cabang', type: 'text', required: true },
      { key: 'name', label: 'Nama cabang', type: 'text', required: true },
      { key: 'address', label: 'Alamat lengkap', type: 'text' },
      { key: 'phone', label: 'Telepon', type: 'text' },
      { key: 'whatsapp', label: 'WhatsApp', type: 'text' },
      { key: 'openHours', label: 'Jam operasional', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ code: '', name: '', address: '', phone: '', whatsapp: '', openHours: '09.00 - 18.00', isActive: true }),
  },
  {
    key: 'roles',
    group: 'Fondasi',
    label: 'Role',
    columns: [
      { label: 'Nama role', render: (r) => String(r.name || '') },
      { label: 'Keterangan', render: (r) => String(r.description || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama role', type: 'text', required: true },
      { key: 'description', label: 'Deskripsi kewenangan', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', description: '', isActive: true }),
  },
  {
    key: 'users',
    group: 'Fondasi',
    label: 'User staf',
    columns: [
      { label: 'Nama', render: (r) => String(r.name || '') },
      { label: 'Email', render: (r) => String(r.email || '') },
      { label: 'Role', render: (r, db) => db.roles.find((x) => x.id === r.roleId)?.name || '-' },
      {
        label: 'Cabang',
        render: (r, db) =>
          r.branchId === 'all'
            ? 'Semua cabang'
            : db.branches.find((b) => b.id === r.branchId)?.name || '-',
      },
    ],
    fields: [
      { key: 'name', label: 'Nama lengkap', type: 'text', required: true },
      { key: 'email', label: 'Email login', type: 'text', required: true },
      { key: 'roleId', label: 'Role', type: 'select', options: (db) => db.roles.map((x) => ({ value: x.id, label: x.name })) },
      {
        key: 'branchId',
        label: 'Penempatan cabang',
        type: 'select',
        options: (db) => [{ value: 'all', label: 'Semua cabang' }, ...db.branches.map((b) => ({ value: b.id, label: b.name }))],
      },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({ name: '', email: '', password: 'demo', roleId: db.roles[1]?.id || 'role-admin', branchId: 'all', isActive: true }),
  },
  {
    key: 'serviceCategories',
    group: 'Portal',
    label: 'Kategori layanan',
    columns: [
      { label: 'Nama kategori', render: (r) => String(r.name || '') },
      { label: 'Deskripsi', render: (r) => String(r.description || '') },
      { label: 'Gambar', render: (r) => String(r.imageKey || 'hair') },
    ],
    fields: [
      { key: 'name', label: 'Nama kategori', type: 'text', required: true },
      { key: 'description', label: 'Deskripsi', type: 'text' },
      {
        key: 'imageKey',
        label: 'Foto tema',
        type: 'select',
        options: () => [
          { value: 'hair', label: 'Perawatan Rambut' },
          { value: 'facial', label: 'Perawatan Wajah' },
          { value: 'nail', label: 'Perawatan Kuku' },
          { value: 'hero', label: 'Interior Salon' },
        ],
      },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', description: '', imageKey: 'hair', isActive: true }),
  },
  {
    key: 'services',
    group: 'Portal',
    label: 'Layanan & harga cabang',
    columns: [
      { label: 'Layanan', render: (r) => String(r.name || '') },
      { label: 'Kategori', render: (r, db) => db.serviceCategories.find((c) => c.id === r.categoryId)?.name || '-' },
      { label: 'Durasi', render: (r) => `${r.durationMin || 0} mnt` },
      {
        label: 'Harga per cabang',
        render: (r, db) => {
          const p = (r.prices as Record<string, number>) || {};
          return db.branches
            .map((b) => `${b.name}: Rp ${(p[b.id] || 0).toLocaleString('id-ID')}`)
            .join(' · ');
        },
      },
    ],
    fields: [
      { key: 'name', label: 'Nama layanan', type: 'text', required: true },
      { key: 'categoryId', label: 'Kategori', type: 'select', options: (db) => db.serviceCategories.map((c) => ({ value: c.id, label: c.name })) },
      { key: 'durationMin', label: 'Durasi standar (menit)', type: 'number' },
      { key: 'description', label: 'Deskripsi layanan', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({
      name: '',
      categoryId: db.serviceCategories[0]?.id || '',
      durationMin: 60,
      prices: Object.fromEntries(db.branches.map((b) => [b.id, 100000])),
      description: '',
      isActive: true,
    }),
  },
  {
    key: 'promos',
    group: 'Portal',
    label: 'Promo & banner',
    columns: [
      { label: 'Judul promo', render: (r) => String(r.title || '') },
      { label: 'Potongan', render: (r) => String(r.discountLabel || '') },
      { label: 'Berlaku s.d.', render: (r) => String(r.validUntil || '') },
    ],
    fields: [
      { key: 'title', label: 'Judul promo', type: 'text', required: true },
      { key: 'subtitle', label: 'Keterangan banner', type: 'text' },
      { key: 'discountLabel', label: 'Label potongan (mis. Hemat 15%)', type: 'text' },
      {
        key: 'branchId',
        label: 'Cabang',
        type: 'select',
        options: (db) => [{ value: 'all', label: 'Semua cabang' }, ...db.branches.map((b) => ({ value: b.id, label: b.name }))],
      },
      { key: 'validUntil', label: 'Berlaku sampai', type: 'date' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ title: '', subtitle: '', discountLabel: '', branchId: 'all', validUntil: '2026-12-31', isActive: true }),
  },
  {
    key: 'membershipTiers',
    group: 'CRM',
    label: 'Tipe membership',
    columns: [
      { label: 'Nama tipe', render: (r) => String(r.name || '') },
      { label: 'Diskon', render: (r) => `${r.discountPercent || 0}%` },
      { label: 'Benefit', render: (r) => String(r.benefit || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama tipe', type: 'text', required: true },
      { key: 'benefit', label: 'Benefit utama', type: 'text' },
      { key: 'priority', label: 'Prioritas (1 tertinggi)', type: 'number' },
      { key: 'discountPercent', label: 'Diskon (%)', type: 'number' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', benefit: '', priority: 3, discountPercent: 0, isActive: true }),
  },
  {
    key: 'vipMembers',
    group: 'CRM',
    label: 'Member VIP',
    columns: [
      { label: 'Nama', render: (r) => String(r.name || '') },
      { label: 'No HP', render: (r) => String(r.phone || '') },
      { label: 'Tipe', render: (r, db) => db.membershipTiers.find((t) => t.id === r.tierId)?.name || '-' },
      { label: 'Cabang', render: (r, db) => db.branches.find((b) => b.id === r.branchId)?.name || '-' },
    ],
    fields: [
      { key: 'name', label: 'Nama member', type: 'text', required: true },
      { key: 'phone', label: 'No HP (login booking VIP)', type: 'text', required: true },
      { key: 'tierId', label: 'Tipe membership', type: 'select', options: (db) => db.membershipTiers.map((t) => ({ value: t.id, label: t.name })) },
      { key: 'branchId', label: 'Cabang favorit', type: 'select', options: (db) => db.branches.map((b) => ({ value: b.id, label: b.name })) },
      { key: 'email', label: 'Email', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({ name: '', phone: '', tierId: db.membershipTiers[0]?.id || '', branchId: db.branches[0]?.id || '', email: '', joinedAt: '2026-12-22', isActive: true }),
  },
  {
    key: 'therapists',
    group: 'CRM',
    label: 'Terapis & kapasitas',
    columns: [
      { label: 'Nama', render: (r) => String(r.name || '') },
      { label: 'Cabang', render: (r, db) => db.branches.find((b) => b.id === r.branchId)?.name || '-' },
      { label: 'Shift', render: (r, db) => db.shifts.find((s) => s.id === r.shiftId)?.name || '-' },
      { label: 'Kapasitas', render: (r) => `${r.capacityPerDay || 0} / hari` },
    ],
    fields: [
      { key: 'name', label: 'Nama terapis', type: 'text', required: true },
      { key: 'branchId', label: 'Cabang', type: 'select', options: (db) => db.branches.map((b) => ({ value: b.id, label: b.name })) },
      { key: 'shiftId', label: 'Shift', type: 'select', options: (db) => db.shifts.map((s) => ({ value: s.id, label: `${s.name} (${s.startHour}-${s.endHour})` })) },
      { key: 'capacityPerDay', label: 'Kapasitas pelanggan/hari', type: 'number' },
      { key: 'specialty', label: 'Spesialisasi', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({ name: '', branchId: db.branches[0]?.id || '', shiftId: db.shifts[0]?.id || '', capacityPerDay: 6, specialty: '', isActive: true }),
  },
  {
    key: 'shifts',
    group: 'HRD',
    label: 'Jadwal & shift',
    columns: [
      { label: 'Nama shift', render: (r) => String(r.name || '') },
      { label: 'Jam mulai - selesai', render: (r) => `${r.startHour} - ${r.endHour}` },
    ],
    fields: [
      { key: 'name', label: 'Nama shift', type: 'text', required: true },
      { key: 'startHour', label: 'Jam mulai', type: 'time' },
      { key: 'endHour', label: 'Jam selesai', type: 'time' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', startHour: '09:00', endHour: '17:00', isActive: true }),
  },
  {
    key: 'departments',
    group: 'HRD',
    label: 'Departemen',
    columns: [
      { label: 'Departemen', render: (r) => String(r.name || '') },
      { label: 'Deskripsi', render: (r) => String(r.description || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama departemen', type: 'text', required: true },
      { key: 'description', label: 'Deskripsi', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', description: '', isActive: true }),
  },
  {
    key: 'positions',
    group: 'HRD',
    label: 'Jabatan',
    columns: [
      { label: 'Jabatan', render: (r) => String(r.name || '') },
      { label: 'Departemen', render: (r, db) => db.departments.find((d) => d.id === r.departmentId)?.name || '-' },
      { label: 'Deskripsi', render: (r) => String(r.description || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama jabatan', type: 'text', required: true },
      { key: 'departmentId', label: 'Departemen', type: 'select', options: (db) => db.departments.map((d) => ({ value: d.id, label: d.name })) },
      { key: 'description', label: 'Deskripsi', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({ name: '', departmentId: db.departments[0]?.id || '', description: '', isActive: true }),
  },
  {
    key: 'employees',
    group: 'HRD',
    label: 'Karyawan',
    columns: [
      { label: 'Nama', render: (r) => String(r.name || '') },
      { label: 'Jabatan', render: (r, db) => db.positions.find((p) => p.id === r.positionId)?.name || '-' },
      { label: 'Cabang', render: (r, db) => db.branches.find((b) => b.id === r.branchId)?.name || '-' },
      { label: 'No HP', render: (r) => String(r.phone || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama karyawan', type: 'text', required: true },
      { key: 'branchId', label: 'Cabang', type: 'select', options: (db) => db.branches.map((b) => ({ value: b.id, label: b.name })) },
      { key: 'departmentId', label: 'Departemen', type: 'select', options: (db) => db.departments.map((d) => ({ value: d.id, label: d.name })) },
      { key: 'positionId', label: 'Jabatan', type: 'select', options: (db) => db.positions.map((p) => ({ value: p.id, label: p.name })) },
      { key: 'shiftId', label: 'Shift', type: 'select', options: (db) => db.shifts.map((s) => ({ value: s.id, label: s.name })) },
      { key: 'phone', label: 'Nomor HP', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({
      name: '',
      branchId: db.branches[0]?.id || '',
      departmentId: db.departments[0]?.id || '',
      positionId: db.positions[0]?.id || '',
      shiftId: db.shifts[0]?.id || '',
      phone: '',
      joinDate: '2026-12-22',
      isActive: true,
    }),
  },
  {
    key: 'kpiIndicators',
    group: 'HRD',
    label: 'Indikator & bobot KPI',
    columns: [
      { label: 'Indikator', render: (r) => String(r.name || '') },
      { label: 'Bobot', render: (r) => `${r.weight || 0}%` },
      { label: 'Keterangan', render: (r) => String(r.description || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama indikator KPI', type: 'text', required: true },
      { key: 'weight', label: 'Bobot (%)', type: 'number' },
      { key: 'description', label: 'Deskripsi', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', weight: 10, description: '', isActive: true }),
  },
  {
    key: 'taskStatuses',
    group: 'HRD',
    label: 'Status task',
    columns: [
      { label: 'Urutan', render: (r) => String(r.order || 0) },
      { label: 'Nama status', render: (r) => String(r.name || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama kolom status', type: 'text', required: true },
      { key: 'order', label: 'Urutan tampil', type: 'number' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', order: 5, colorKey: 'neutral', isActive: true }),
  },
  {
    key: 'payrollComponents',
    group: 'HRD',
    label: 'Komponen payroll',
    columns: [
      { label: 'Komponen', render: (r) => String(r.name || '') },
      { label: 'Jenis', render: (r) => String(r.type || '') },
      { label: 'Referensi', render: (r) => String(r.referenceNote || '') },
    ],
    fields: [
      { key: 'name', label: 'Nama komponen', type: 'text', required: true },
      {
        key: 'type',
        label: 'Jenis',
        type: 'select',
        options: () => [
          { value: 'Komisi', label: 'Komisi' },
          { value: 'Tunjangan', label: 'Tunjangan' },
          { value: 'Kehadiran', label: 'Kehadiran' },
          { value: 'Bonus KPI', label: 'Bonus KPI' },
        ],
      },
      { key: 'referenceNote', label: 'Catatan acuan laporan', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ name: '', type: 'Komisi', referenceNote: '', isActive: true }),
  },
  {
    key: 'accountCategories',
    group: 'Akuntansi',
    label: 'Kategori akun',
    columns: [
      { label: 'Kode', render: (r) => String(r.code || '') },
      { label: 'Nama', render: (r) => String(r.name || '') },
      { label: 'Saldo normal', render: (r) => String(r.normalBalance || '') },
    ],
    fields: [
      { key: 'code', label: 'Kode', type: 'text', required: true },
      {
        key: 'name',
        label: 'Nama kategori',
        type: 'select',
        required: true,
        options: () => [
          { value: 'Aset', label: 'Aset' },
          { value: 'Kewajiban', label: 'Kewajiban' },
          { value: 'Modal', label: 'Modal' },
          { value: 'Pendapatan', label: 'Pendapatan' },
          { value: 'Beban', label: 'Beban' },
        ],
      },
      {
        key: 'normalBalance',
        label: 'Saldo normal',
        type: 'select',
        options: () => [
          { value: 'debit', label: 'Debit' },
          { value: 'credit', label: 'Kredit' },
        ],
      },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: () => ({ code: '', name: 'Beban', normalBalance: 'debit', isActive: true }),
  },
  {
    key: 'accountSubcategories',
    group: 'Akuntansi',
    label: 'Subkategori akun',
    columns: [
      { label: 'Kode', render: (r) => String(r.code || '') },
      { label: 'Nama', render: (r) => String(r.name || '') },
      { label: 'Kategori', render: (r, db) => db.accountCategories.find((c) => c.id === r.categoryId)?.name || '-' },
    ],
    fields: [
      { key: 'code', label: 'Kode', type: 'text', required: true },
      { key: 'name', label: 'Nama subkategori', type: 'text', required: true },
      { key: 'categoryId', label: 'Kategori induk', type: 'select', options: (db) => db.accountCategories.map((c) => ({ value: c.id, label: c.name })) },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({ code: '', name: '', categoryId: db.accountCategories[0]?.id || '', isActive: true }),
  },
  {
    key: 'accounts',
    group: 'Akuntansi',
    label: 'Akun & saldo awal',
    columns: [
      { label: 'Kode', render: (r) => String(r.code || '') },
      { label: 'Nama akun', render: (r) => String(r.name || '') },
      { label: 'Subkategori', render: (r, db) => db.accountSubcategories.find((s) => s.id === r.subcategoryId)?.name || '-' },
      { label: 'Saldo awal', render: (r) => `Rp ${Number(r.openingBalance || 0).toLocaleString('id-ID')}` },
    ],
    fields: [
      { key: 'code', label: 'Kode akun', type: 'text', required: true },
      { key: 'name', label: 'Nama akun', type: 'text', required: true },
      { key: 'subcategoryId', label: 'Subkategori', type: 'select', options: (db) => db.accountSubcategories.map((s) => ({ value: s.id, label: s.name })) },
      { key: 'openingBalance', label: 'Saldo awal (Rp)', type: 'number' },
      { key: 'isCashBank', label: 'Termasuk Kas / Bank (Arus Kas)', type: 'checkbox' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({ code: '', name: '', subcategoryId: db.accountSubcategories[0]?.id || '', openingBalance: 0, isCashBank: false, isActive: true }),
  },
  {
    key: 'accountMappings',
    group: 'Akuntansi',
    label: 'Mapping akun',
    columns: [
      { label: 'Transaksi', render: (r) => String(r.label || '') },
      { label: 'Debit', render: (r, db) => db.accounts.find((a) => a.id === r.debitAccountId)?.name || '-' },
      { label: 'Kredit', render: (r, db) => db.accounts.find((a) => a.id === r.creditAccountId)?.name || '-' },
    ],
    fields: [
      { key: 'label', label: 'Nama mapping', type: 'text', required: true },
      { key: 'key', label: 'Kunci sistem', type: 'text', required: true },
      { key: 'debitAccountId', label: 'Akun Debit', type: 'select', options: (db) => db.accounts.map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })) },
      { key: 'creditAccountId', label: 'Akun Kredit', type: 'select', options: (db) => db.accounts.map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })) },
      { key: 'description', label: 'Keterangan', type: 'text' },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({ label: '', key: '', debitAccountId: db.accounts[0]?.id || '', creditAccountId: db.accounts[7]?.id || '', description: '', isActive: true }),
  },
  {
    key: 'bankAccounts',
    group: 'Akuntansi',
    label: 'Rekening kas / bank',
    columns: [
      { label: 'Bank / Kas', render: (r) => String(r.bankName || '') },
      { label: 'Nomor rekening', render: (r) => String(r.accountNumber || '') },
      { label: 'Atas nama', render: (r) => String(r.accountHolder || '') },
    ],
    fields: [
      { key: 'bankName', label: 'Nama bank / kas', type: 'text', required: true },
      { key: 'accountNumber', label: 'Nomor rekening', type: 'text', required: true },
      { key: 'accountHolder', label: 'Atas nama', type: 'text' },
      {
        key: 'branchId',
        label: 'Cabang',
        type: 'select',
        options: (db) => [{ value: 'all', label: 'Semua cabang' }, ...db.branches.map((b) => ({ value: b.id, label: b.name }))],
      },
      { key: 'linkedAccountId', label: 'Akun COA terhubung', type: 'select', options: (db) => db.accounts.map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })) },
      { key: 'isActive', label: 'Aktif', type: 'checkbox' },
    ],
    defaults: (db) => ({
      bankName: '',
      accountNumber: '',
      accountHolder: '',
      branchId: 'all',
      linkedAccountId: db.accounts.find((a) => a.isCashBank)?.id || db.accounts[0]?.id || '',
      isActive: true,
    }),
  },
];

const RBAC_MODULES: { key: ModuleKey; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard cabang' },
  { key: 'pusat', label: 'Monitoring Pusat' },
  { key: 'reservasi', label: 'Papan antrian' },
  { key: 'member', label: 'Member & laporan' },
  { key: 'portal', label: 'Portal pelanggan' },
  { key: 'booking', label: 'Booking VIP' },
  { key: 'tugas', label: 'Tugas tim (HRD)' },
  { key: 'kpi', label: 'KPI & recap' },
  { key: 'akuntansi', label: 'Akuntansi' },
  { key: 'master', label: 'Master data & akses' },
];

const NEXT_LEVEL: Record<AccessLevel, AccessLevel> = { full: 'view', view: 'none', none: 'full' };
const LEVEL_LABEL: Record<AccessLevel, string> = { full: 'Penuh', view: 'Lihat', none: 'Tidak' };
const LEVEL_TONE: Record<AccessLevel, string> = {
  full: 'text-[#0B574A]',
  view: 'text-[#1B4B91]',
  none: 'text-[#8F8289]',
};

export function MasterDataView() {
  const {
    db,
    updateDb,
    getAccess,
    resetDemoDb,
    exportDbJson,
    importDbJson,
    notify,
  } = useErpStore();
  const canEdit = getAccess('master') === 'full';

  const [section, setSection] = useState<MasterSection>('data');
  const [masterKey, setMasterKey] = useState<MasterKey>('branches');
  const [search, setSearch] = useState('');
  const [rbacBranchId, setRbacBranchId] = useState(db.branches[0]?.id || 'cab-dad');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [formState, setFormState] = useState<Record<string, unknown>>({});
  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);
  const [resetConfirm, setResetConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const cfg = MASTER_CONFIGS.find((c) => c.key === masterKey) || MASTER_CONFIGS[0];
  const rawRows = (db[masterKey] as unknown as Record<string, unknown>[]) || [];

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rawRows;
    return rawRows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [rawRows, search]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return db.auditLogs.filter((l) => {
      if (auditActionFilter !== 'all' && l.action !== auditActionFilter) return false;
      if (q && !`${l.userName} ${l.module} ${l.branchName} ${l.detail}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [db.auditLogs, auditSearch, auditActionFilter]);

  const openCreate = () => {
    setEditingRow(null);
    setFormState(cfg.defaults(db));
    setModalOpen(true);
  };

  const openEdit = (row: Record<string, unknown>) => {
    setEditingRow(row);
    if (masterKey === 'services') {
      const p = (row.prices as Record<string, number>) || {};
      const nextPrices: Record<string, number> = {};
      db.branches.forEach((b) => {
        nextPrices[b.id] = p[b.id] ?? 0;
      });
      setFormState({ ...row, prices: nextPrices });
    } else {
      setFormState({ ...row });
    }
    setModalOpen(true);
  };

  const saveRow = () => {
    const reqMissing = cfg.fields.some(
      (f) => f.required && !String(formState[f.key] ?? '').trim(),
    );
    if (reqMissing) {
      notify('Mohon lengkapi seluruh kolom wajib.', 'err');
      return;
    }

    const payload: Record<string, unknown> = { ...formState };
    if (masterKey === 'services') {
      const rawPrices = (formState.prices as Record<string, unknown>) || {};
      const cleanPrices: Record<string, number> = {};
      db.branches.forEach((b) => {
        cleanPrices[b.id] = Math.max(0, Number(rawPrices[b.id]) || 0);
      });
      payload.prices = cleanPrices;
    }

    cfg.fields.forEach((f) => {
      if (f.type === 'number' && payload[f.key] !== undefined) {
        payload[f.key] = Number(payload[f.key]) || 0;
      }
    });

    if (editingRow) {
      const id = String(editingRow.id);
      updateDb(
        (prev) => {
          const list = (prev[masterKey] as unknown as Record<string, unknown>[]) || [];
          return {
            ...prev,
            [masterKey]: list.map((r) => (String(r.id) === id ? { ...r, ...payload } : r)),
          } as ErpDatabase;
        },
        {
          module: `Master ${cfg.label}`,
          action: 'update',
          detail: `Ubah data "${String(payload.name || payload.title || payload.label || payload.bankName || id)}"`,
        },
      );
      notify(`Data ${cfg.label} diperbarui`);
    } else {
      const created = { id: genId(masterKey.slice(0, 3)), ...payload };
      updateDb(
        (prev) => {
          const list = (prev[masterKey] as unknown as Record<string, unknown>[]) || [];
          return {
            ...prev,
            [masterKey]: [...list, created],
          } as ErpDatabase;
        },
        {
          module: `Master ${cfg.label}`,
          action: 'create',
          detail: `Tambah data "${String(payload.name || payload.title || payload.label || payload.bankName || created.id)}"`,
        },
      );
      notify(`Data ${cfg.label} ditambahkan`);
    }
    setModalOpen(false);
  };

  const toggleActiveRow = (row: Record<string, unknown>) => {
    const id = String(row.id);
    const nextActive = row.isActive === false;
    updateDb(
      (prev) => {
        const list = (prev[masterKey] as unknown as Record<string, unknown>[]) || [];
        return {
          ...prev,
          [masterKey]: list.map((r) => (String(r.id) === id ? { ...r, isActive: nextActive } : r)),
        } as ErpDatabase;
      },
      {
        module: `Master ${cfg.label}`,
        action: 'status',
        detail: `${nextActive ? 'Aktifkan' : 'Nonaktifkan'} "${String(row.name || row.title || row.label || id)}"`,
      },
    );
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([exportDbJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `erp-salon-backup-db-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup database lokal (.json) berhasil diunduh');
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importDbJson(String(reader.result || ''));
      if (!res.ok) notify(res.error || 'Gagal membaca file JSON', 'err');
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#221A1F]">
            Master data, hak akses &amp; database lokal
          </h1>
          <p className="mt-1 text-xs text-[#6B5F66]">
            Seluruh 21 tabel master terpisah sesuai quotation, matriks RBAC per cabang, audit log otomatis, dan backup JSON
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#E4DEE1] bg-white p-1">
          {(
            [
              ['data', 'Master data'],
              ['rbac', 'Hak akses role'],
              ['audit', 'Audit log'],
              ['db', 'Database lokal'],
            ] as [MasterSection, string][]
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSection(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === k ? 'bg-[#3A1230] text-white' : 'text-[#4F4349] hover:bg-[#F5F1F3]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Section 1: 21 Dedicated Master Data Tables */}
      {section === 'data' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <aside className="rounded-xl border border-[#E4DEE1] bg-white p-3 xl:col-span-3 space-y-3 max-h-[680px] overflow-y-auto">
            {['Fondasi', 'Portal', 'CRM', 'HRD', 'Akuntansi'].map((grp) => (
              <div key={grp} className="space-y-1">
                <div className="px-2 text-[11px] font-bold text-[#8F8289]">{grp}</div>
                {MASTER_CONFIGS.filter((c) => c.group === grp).map((c) => {
                  const count = ((db[c.key] as unknown[]) || []).length;
                  const active = c.key === masterKey;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => {
                        setMasterKey(c.key);
                        setSearch('');
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                        active ? 'bg-[#3A1230] text-white' : 'text-[#3A3035] hover:bg-[#F5F1F3]'
                      }`}
                    >
                      <span className="truncate">{c.label}</span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          active ? 'text-[#F7DCE7]' : 'text-[#8F8289]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 xl:col-span-9 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#221A1F]">{cfg.label}</h2>
                <p className="text-xs text-[#6B5F66]">
                  Modul {cfg.group} · {filteredRows.length} data tersimpan lokal
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8F8289]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Cari ${cfg.label.toLowerCase()}...`}
                    className="h-9 rounded-lg border border-[#CFC6CB] pl-8 pr-3 text-xs"
                  />
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={openCreate}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#A81E55] px-3.5 text-xs font-semibold text-white hover:bg-[#8C1746] whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah data
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                    {cfg.columns.map((col) => (
                      <th key={col.label} className="px-3 py-2.5 font-semibold">
                        {col.label}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEBED]">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={cfg.columns.length + 2}
                        className="px-3 py-8 text-center text-[#6B5F66]"
                      >
                        Tidak ada data ditemukan.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr key={String(row.id)} className="hover:bg-[#FAF8F9]">
                        {cfg.columns.map((col) => (
                          <td key={col.label} className="px-3 py-2.5">
                            {col.render(row, db)}
                          </td>
                        ))}
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => toggleActiveRow(row)}
                            className={`text-xs font-semibold ${
                              row.isActive === false ? 'text-[#9A1F18]' : 'text-[#0B574A]'
                            } ${canEdit ? 'hover:underline' : ''}`}
                          >
                            {row.isActive === false ? 'Nonaktif' : 'Aktif'}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canEdit && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(row)}
                                className="rounded p-1.5 text-[#5C4F56] hover:bg-[#EFEBED]"
                                aria-label="Edit data"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(row)}
                                className="rounded p-1.5 text-[#9A1F18] hover:bg-[#FDF1F0]"
                                aria-label="Hapus data"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Section 2: RBAC Matrix */}
      {section === 'rbac' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#221A1F]">
                Matriks hak akses per menu, role &amp; cabang
              </h2>
              <p className="text-xs text-[#6B5F66]">
                Klik sel untuk mengganti hak akses (Penuh / Lihat / Tidak) — langsung berlaku pada menu &amp; tombol aksi
              </p>
            </div>
            <select
              value={rbacBranchId}
              onChange={(e) => setRbacBranchId(e.target.value)}
              className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs font-semibold"
            >
              {db.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Cabang {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-3 py-2.5 font-semibold">Modul / Menu</th>
                  {db.roles.map((r) => (
                    <th key={r.id} className="px-3 py-2.5 text-center font-semibold">
                      {r.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED]">
                {RBAC_MODULES.map((mod) => (
                  <tr key={mod.key}>
                    <td className="px-3 py-2.5 font-semibold text-[#221A1F]">{mod.label}</td>
                    {db.roles.map((role) => {
                      const pKey = `${rbacBranchId}:${role.id}:${mod.key}`;
                      const level: AccessLevel =
                        role.id === 'role-owner' ? 'full' : db.permissions[pKey] || 'none';
                      return (
                        <td key={role.id} className="px-3 py-2 text-center">
                          <button
                            type="button"
                            disabled={!canEdit || role.id === 'role-owner'}
                            onClick={() => {
                              const next = NEXT_LEVEL[level];
                              updateDb(
                                (prev) => ({
                                  ...prev,
                                  permissions: { ...prev.permissions, [pKey]: next },
                                }),
                                {
                                  module: 'RBAC',
                                  action: 'update',
                                  detail: `Ubah akses ${role.name} pada ${mod.label} menjadi ${LEVEL_LABEL[next]}`,
                                  branchName: db.branches.find((b) => b.id === rbacBranchId)?.name,
                                },
                              );
                            }}
                            className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${LEVEL_TONE[level]} ${
                              canEdit && role.id !== 'role-owner'
                                ? 'hover:bg-[#F5F1F3]'
                                : 'cursor-default opacity-80'
                            }`}
                          >
                            {LEVEL_LABEL[level]}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 3: Audit Log */}
      {section === 'audit' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#221A1F]">Audit log aktivitas sistem</h2>
              <p className="text-xs text-[#6B5F66]">
                Tercatat otomatis setiap perubahan booking, tugas, jurnal, tutup buku, master data, dan login
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="search"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Cari user, modul, aktivitas..."
                className="h-9 rounded-lg border border-[#CFC6CB] px-3 text-xs"
              />
              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="h-9 rounded-lg border border-[#CFC6CB] bg-white px-3 text-xs"
              >
                <option value="all">Semua aksi</option>
                <option value="create">Tambah</option>
                <option value="update">Ubah</option>
                <option value="delete">Hapus</option>
                <option value="status">Status</option>
                <option value="post">Posting jurnal</option>
                <option value="lock">Tutup buku</option>
                <option value="login">Login</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFC6CB] bg-[#FAF8F9] text-[#6B5F66]">
                  <th className="px-3 py-2.5 font-semibold">Waktu</th>
                  <th className="px-3 py-2.5 font-semibold">User</th>
                  <th className="px-3 py-2.5 font-semibold">Cabang</th>
                  <th className="px-3 py-2.5 font-semibold">Modul / Aksi</th>
                  <th className="px-3 py-2.5 font-semibold">Aktivitas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBED]">
                {filteredAudit.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-[#6B5F66]">
                      Tidak ada aktivitas audit yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredAudit.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2 font-mono text-[11px] tabular-nums whitespace-nowrap">
                        {formatDateTimeID(l.timestamp)}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[#221A1F] whitespace-nowrap">
                        {l.userName}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{l.branchName}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-[#5C4F56]">
                        {l.module} · {l.action}
                      </td>
                      <td className="px-3 py-2 text-[#3A3035]">{l.detail}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 4: Local Database Management */}
      {section === 'db' && (
        <section className="rounded-xl border border-[#E4DEE1] bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#221A1F]">Manajemen database lokal</h2>
            <p className="mt-1 text-xs text-[#6B5F66]">
              Seluruh perubahan CRUD prototipe disimpan otomatis di browser (localStorage). Anda dapat
              mengunduh cadangan JSON, memulihkan data dari file backup, atau mereset ke data demo awal.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Reservasi', db.reservations.length],
              ['Member VIP', db.vipMembers.length],
              ['Tugas HRD', db.tasks.length],
              ['Jurnal Akuntansi', db.journals.length],
              ['Akun COA', db.accounts.length],
              ['Karyawan / Terapis', `${db.employees.length} / ${db.therapists.length}`],
              ['Layanan', db.services.length],
              ['Audit Log', db.auditLogs.length],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-lg border border-[#E4DEE1] bg-[#FAF8F9] p-3">
                <div className="text-[11px] text-[#6B5F66]">{label}</div>
                <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#221A1F]">
                  {val}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#3A1230] px-4 text-xs font-semibold text-white hover:bg-[#2B0C23]"
            >
              <Download className="h-4 w-4" />
              Ekspor database (.json)
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#CFC6CB] bg-white px-4 text-xs font-semibold text-[#221A1F] hover:border-[#A81E55]"
            >
              <Upload className="h-4 w-4" />
              Impor database (.json)
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                handleImportFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => setResetConfirm(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E6B8B5] bg-white px-4 text-xs font-semibold text-[#9A1F18] hover:bg-[#FDF1F0]"
            >
              <RotateCcw className="h-4 w-4" />
              Reset data demo awal
            </button>
          </div>
        </section>
      )}

      {/* Generic Typed CRUD Modal for all 21 Master Tables */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRow ? `Edit ${cfg.label}` : `Tambah ${cfg.label}`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cfg.fields.map((f) => {
            if (f.type === 'checkbox') {
              return (
                <label key={f.key} className="flex items-center gap-2 pt-2 text-xs font-semibold text-[#221A1F] sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(formState[f.key])}
                    onChange={(e) => setFormState((prev) => ({ ...prev, [f.key]: e.target.checked }))}
                    className="h-4 w-4 rounded border-[#CFC6CB]"
                  />
                  {f.label}
                </label>
              );
            }
            if (f.type === 'select') {
              const opts = f.options ? f.options(db) : [];
              return (
                <label key={f.key} className="space-y-1">
                  <span className="text-xs font-semibold text-[#4A3F45]">{f.label}</span>
                  <select
                    value={String(formState[f.key] ?? '')}
                    onChange={(e) => setFormState((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-[#CFC6CB] px-2.5 text-xs"
                  >
                    {opts.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              );
            }
            if (f.type === 'time') {
              const parsed = parseTimeToMin(String(formState[f.key] ?? '09:00')) ?? 540;
              return (
                <div key={f.key} className="space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#4A3F45]">{f.label}</span>
                    <span className="text-[11px] text-[#6B5F66]">Dropdown atau manual</span>
                  </div>
                  <TimeInput
                    valueMin={parsed}
                    onChangeMin={(min) =>
                      setFormState((prev) => ({ ...prev, [f.key]: formatMinToInputTime(min) }))
                    }
                    startMin={360}
                    endMin={1380}
                    stepMin={30}
                    ariaLabel={f.label}
                  />
                </div>
              );
            }
            return (
              <label key={f.key} className="space-y-1">
                <span className="text-xs font-semibold text-[#4A3F45]">{f.label}</span>
                <input
                  type={f.type}
                  value={String(formState[f.key] ?? '')}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 text-xs"
                />
              </label>
            );
          })}
          {masterKey === 'services' &&
            db.branches.map((b) => {
              const priceMap = (formState.prices as Record<string, number | string>) || {};
              return (
                <label key={`price-${b.id}`} className="space-y-1">
                  <span className="text-xs font-semibold text-[#4A3F45]">
                    Harga Cabang {b.name} (Rp)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={String(priceMap[b.id] ?? 0)}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        prices: {
                          ...((prev.prices as Record<string, number | string>) || {}),
                          [b.id]: e.target.value,
                        },
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-[#CFC6CB] px-3 font-mono text-xs tabular-nums"
                  />
                </label>
              );
            })}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setModalOpen(false)}
            className="rounded-lg border border-[#CFC6CB] bg-white px-4 py-2 text-xs font-semibold text-[#221A1F]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={saveRow}
            className="rounded-lg bg-[#A81E55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8C1746]"
          >
            Simpan
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus data ${cfg.label}`}
        message="Data yang dihapus akan langsung hilang dari database lokal dan dicatat ke Audit Log."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = String(deleteTarget.id);
          updateDb(
            (prev) => {
              const list = (prev[masterKey] as unknown as Record<string, unknown>[]) || [];
              return {
                ...prev,
                [masterKey]: list.filter((r) => String(r.id) !== id),
              } as ErpDatabase;
            },
            {
              module: `Master ${cfg.label}`,
              action: 'delete',
              detail: `Hapus data "${String(deleteTarget.name || deleteTarget.title || deleteTarget.label || deleteTarget.bankName || id)}"`,
            },
          );
          setDeleteTarget(null);
          notify(`Data ${cfg.label} dihapus`);
        }}
      />

      <ConfirmDialog
        open={resetConfirm}
        title="Reset seluruh database lokal?"
        message="Semua perubahan Anda akan dikembalikan ke data demo awal. Sebaiknya ekspor backup JSON terlebih dahulu jika diperlukan."
        confirmLabel="Ya, reset sekarang"
        onCancel={() => setResetConfirm(false)}
        onConfirm={() => {
          resetDemoDb();
          setResetConfirm(false);
        }}
      />
    </div>
  );
}
