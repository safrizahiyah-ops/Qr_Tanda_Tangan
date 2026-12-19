import { useCallback, useEffect, useState } from 'react';
import {
  Menu,
  Plus,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  getFirebaseConsoleUrl,
  googleProvider,
  handleFirestoreError,
  isQuotaExceededError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { generateSafeId } from './lib/utils';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_SETTINGS,
  FIELD_LIMITS,
  type AdminUser,
  type AppSettings,
  type AuditLog,
  type NavTab,
  type SignatureRecord,
  type UserRole,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { CreateSignatureView } from './components/CreateSignatureView';
import { QrGeneratorView } from './components/QrGeneratorView';
import { VerifyQrView } from './components/VerifyQrView';
import { DatabaseView } from './components/DatabaseView';
import { AuditAndAccessView } from './components/AuditAndAccessView';

const PAGE_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Ringkasan tanda tangan digital, QR Code, dan aktivitas verifikasi',
  },
  create: {
    title: 'Buat Tanda Tangan',
    subtitle: 'Gambar langsung, unggah file PNG/JPG, atau ketik nama bergaya digital',
  },
  qr: {
    title: 'Generator QR Code',
    subtitle: 'Kartu identitas tanda tangan digital, unduh PNG/SVG/PDF, dan cetak',
  },
  verify: {
    title: 'Verifikasi QR Code',
    subtitle: 'Pindai QR Code dengan kamera perangkat atau periksa token unik',
  },
  database: {
    title: 'Database Tanda Tangan',
    subtitle: 'Kelola seluruh penandatangan, status QR Code, dan ekspor Excel',
  },
  audit: {
    title: 'Riwayat & Hak Akses',
    subtitle: 'Catatan audit perubahan data, akses operator, dan profil instansi',
  },
};

function MainApp() {
  // Check if URL contains ?verify=<TOKEN> for instant public QR verification
  const initialUrlToken =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('verify')?.trim() || ''
      : '';

  const [publicVerifyMode, setPublicVerifyMode] = useState<boolean>(
    Boolean(initialUrlToken)
  );
  const [publicVerifyToken, setPublicVerifyToken] = useState<string>(initialUrlToken);

  // Auth & Role state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedQrId, setSelectedQrId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Data state (Firestore)
  const [signatures, setSignatures] = useState<SignatureRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState<Omit<AppSettings, 'updatedBy' | 'updatedAt'>>(
    DEFAULT_SETTINGS
  );
  const [dataLoading, setDataLoading] = useState(false);

  const notify = useCallback((type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4200);
  }, []);

  // Boot connection test
  useEffect(() => {
    testConnection();
  }, []);

  // Auth state observer & RBAC check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);

      if (!firebaseUser) {
        setUserRole(null);
        setAuthReady(true);
        return;
      }

      const email = (firebaseUser.email || '').toLowerCase();
      if (!firebaseUser.emailVerified || !email) {
        setUserRole(null);
        setAuthReady(true);
        return;
      }

      try {
        if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
          setUserRole('super_admin');
          // Ensure bootstrapped admin record exists in adminEmails once
          const adminRef = doc(db, 'adminEmails', email);
          const snap = await getDoc(adminRef);
          if (!snap.exists()) {
            const now = serverTimestamp();
            await setDoc(adminRef, {
              email,
              displayName: (firebaseUser.displayName || 'Super Admin').slice(
                0,
                FIELD_LIMITS.displayNameMax
              ),
              role: 'super_admin',
              isActive: true,
              createdAt: now,
              updatedAt: now,
            });
          }
        } else {
          const adminRef = doc(db, 'adminEmails', email);
          const snap = await getDoc(adminRef);
          if (snap.exists()) {
            const data = snap.data() as AdminUser;
            setUserRole(data.isActive ? data.role : null);
          } else {
            // Grant immediate operator access and register the account for visibility
            setUserRole('operator');
            const now = serverTimestamp();
            await setDoc(adminRef, {
              email,
              displayName: (firebaseUser.displayName || email.split('@')[0] || 'Operator').slice(
                0,
                FIELD_LIMITS.displayNameMax
              ),
              role: 'operator',
              isActive: true,
              createdAt: now,
              updatedAt: now,
            });
          }
        }
      } catch (err) {
        if (isQuotaExceededError(err)) {
          notify(
            'error',
            `Kuota harian Firestore tercapai. Reset besok pukul 00:00 waktu Pasifik. Info: ${getFirebaseConsoleUrl()}`
          );
        } else {
          setUserRole(email === BOOTSTRAPPED_ADMIN_EMAIL ? 'super_admin' : 'operator');
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [notify]);

  // Bounded one-time reads (quota-efficient)
  const loadWorkspaceData = useCallback(async () => {
    if (!auth.currentUser || !userRole) return;
    setDataLoading(true);
    try {
      const sigQuery = query(
        collection(db, 'signatures'),
        orderBy('createdAt', 'desc'),
        limit(100)
      );
      const logQuery = query(
        collection(db, 'auditLogs'),
        orderBy('createdAt', 'desc'),
        limit(60)
      );

      const [sigSnap, logSnap, setSnap] = await Promise.all([
        getDocs(sigQuery).catch((e) => {
          handleFirestoreError(e, OperationType.LIST, 'signatures');
        }),
        getDocs(logQuery).catch((e) => {
          handleFirestoreError(e, OperationType.LIST, 'auditLogs');
        }),
        getDoc(doc(db, 'settings', 'appConfig')).catch(() => null),
      ]);

      const sigRows: SignatureRecord[] = sigSnap.docs.map(
        (d) => d.data() as SignatureRecord
      );
      const logRows: AuditLog[] = logSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AuditLog, 'id'>),
      }));

      setSignatures(sigRows);
      setAuditLogs(logRows);

      if (setSnap && setSnap.exists()) {
        const sd = setSnap.data() as AppSettings;
        setSettings({
          institutionName: sd.institutionName || DEFAULT_SETTINGS.institutionName,
          institutionSubtitle:
            sd.institutionSubtitle || DEFAULT_SETTINGS.institutionSubtitle,
          institutionAddress:
            sd.institutionAddress || DEFAULT_SETTINGS.institutionAddress,
          city: sd.city || DEFAULT_SETTINGS.city,
          institutionLogoUrl: sd.institutionLogoUrl || '',
        });
      }

      if (userRole === 'super_admin') {
        const admSnap = await getDocs(
          query(collection(db, 'adminEmails'), limit(50))
        ).catch(() => null);
        if (admSnap) {
          setAdmins(admSnap.docs.map((d) => d.data() as AdminUser));
        }
      }
    } catch (err) {
      if (isQuotaExceededError(err)) {
        notify('error', 'Kuota harian Firestore habis. Coba lagi besok.');
      } else {
        notify('error', 'Gagal memuat data dari database.');
      }
    } finally {
      setDataLoading(false);
    }
  }, [userRole, notify]);

  useEffect(() => {
    if (authReady && user && userRole) {
      loadWorkspaceData();
    }
  }, [authReady, user, userRole, loadWorkspaceData]);

  // Auth actions
  const handleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setPublicVerifyMode(false);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Jendela login ditutup sebelum selesai.');
      } else if (code === 'auth/cancelled-popup-request') {
        setAuthError('Permintaan login sebelumnya dibatalkan. Silakan klik tombol login sekali saja.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domain "${host}" belum diizinkan di Firebase Authentication. Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up login diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError('Metode login Google belum diaktifkan di Firebase Console → Authentication → Sign-in method.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Koneksi jaringan gagal saat menghubungi server Google. Periksa internet Anda.');
      } else {
        setAuthError(
          `Gagal masuk dengan Google${code ? ` (${code})` : ''}. Pastikan domain sudah terdaftar di Firebase Authorized domains dan pop-up browser diizinkan.`
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setSignatures([]);
    setAuditLogs([]);
    setAdmins([]);
    setUserRole(null);
    setActiveTab('dashboard');
  };

  // Mutation handlers
  const handleToggleSignatureStatus = async (record: SignatureRecord) => {
    if (!user) return;
    const nextStatus = record.status === 'active' ? 'inactive' : 'active';
    const logId = generateSafeId('LOG');
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.update(doc(db, 'signatures', record.id), {
        status: nextStatus,
        updatedAt: now,
      });
      batch.update(doc(db, 'verifications', record.token), {
        status: nextStatus,
        updatedAt: now,
      });
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'TOGGLE_STATUS',
        targetId: record.id,
        targetLabel: `${record.signerName} (${record.registrationNumber})`.slice(
          0,
          FIELD_LIMITS.auditTargetLabelMax
        ),
        details: `Mengubah status QR Code ${record.token} menjadi ${
          nextStatus === 'active' ? 'AKTIF' : 'NONAKTIF'
        }.`.slice(0, FIELD_LIMITS.auditDetailsMax),
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: now,
      });

      await batch.commit();
      notify(
        'success',
        `QR Code ${record.signerName} sekarang ${
          nextStatus === 'active' ? 'Aktif' : 'Nonaktif'
        }.`
      );
      await loadWorkspaceData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `signatures/${record.id}`);
    }
  };

  const handleEditSignature = async (
    record: SignatureRecord,
    updates: {
      signerName: string;
      signerTitle: string;
      institution: string;
      nip: string;
      documentTitle: string;
      documentNumber: string;
    }
  ) => {
    if (!user) return;
    const logId = generateSafeId('LOG');
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.update(doc(db, 'signatures', record.id), {
        signerName: updates.signerName,
        signerTitle: updates.signerTitle,
        institution: updates.institution,
        nip: updates.nip,
        documentTitle: updates.documentTitle,
        documentNumber: updates.documentNumber,
        updatedAt: now,
      });
      batch.update(doc(db, 'verifications', record.token), {
        signerName: updates.signerName,
        signerTitle: updates.signerTitle,
        institution: updates.institution,
        documentTitle: updates.documentTitle,
        documentNumber: updates.documentNumber,
        updatedAt: now,
      });
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'UPDATE_SIGNATURE',
        targetId: record.id,
        targetLabel: `${updates.signerName} (${record.registrationNumber})`.slice(
          0,
          FIELD_LIMITS.auditTargetLabelMax
        ),
        details: `Memperbarui informasi identitas dan dokumen terkait untuk ${record.token}.`.slice(
          0,
          FIELD_LIMITS.auditDetailsMax
        ),
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: now,
      });

      await batch.commit();
      notify('success', `Data tanda tangan ${updates.signerName} berhasil diperbarui.`);
      await loadWorkspaceData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `signatures/${record.id}`);
    }
  };

  const handleDeleteSignature = async (record: SignatureRecord) => {
    if (!user) return;
    const logId = generateSafeId('LOG');
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'signatures', record.id));
      batch.delete(doc(db, 'verifications', record.token));
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'DELETE_SIGNATURE',
        targetId: record.id,
        targetLabel: `${record.signerName} (${record.registrationNumber})`.slice(
          0,
          FIELD_LIMITS.auditTargetLabelMax
        ),
        details: `Menghapus permanen data tanda tangan dan mencabut token ${record.token}.`.slice(
          0,
          FIELD_LIMITS.auditDetailsMax
        ),
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      if (selectedQrId === record.id) setSelectedQrId(null);
      notify('success', `Data ${record.signerName} telah dihapus permanen.`);
      await loadWorkspaceData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `signatures/${record.id}`);
    }
  };

  const handleLogExport = async (count: number) => {
    if (!user) return;
    try {
      const logId = generateSafeId('LOG');
      await setDoc(doc(db, 'auditLogs', logId), {
        action: 'EXPORT_DATA',
        targetId: 'database-xlsx',
        targetLabel: `${count} Data Tanda Tangan`,
        details: `Mengekspor ${count} rekaman database tanda tangan ke format Excel (.xlsx).`,
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: serverTimestamp(),
      });
      await loadWorkspaceData();
    } catch {
      // Non-blocking audit log on export
    }
  };

  const handleAddAdmin = async (data: {
    email: string;
    displayName: string;
    role: UserRole;
  }) => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      const logId = generateSafeId('LOG');

      batch.set(doc(db, 'adminEmails', data.email), {
        email: data.email,
        displayName: data.displayName,
        role: data.role,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'CREATE_ADMIN',
        targetId: data.email,
        targetLabel: `${data.displayName} (${data.role})`.slice(
          0,
          FIELD_LIMITS.auditTargetLabelMax
        ),
        details: `Menambahkan hak akses ${data.role} untuk email ${data.email}.`.slice(
          0,
          FIELD_LIMITS.auditDetailsMax
        ),
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: now,
      });

      await batch.commit();
      notify('success', `Hak akses untuk ${data.email} berhasil ditambahkan.`);
      await loadWorkspaceData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `adminEmails/${data.email}`);
    }
  };

  const handleToggleAdminActive = async (admin: AdminUser) => {
    if (!user) return;
    const nextActive = !admin.isActive;
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      const logId = generateSafeId('LOG');

      batch.update(doc(db, 'adminEmails', admin.email), {
        isActive: nextActive,
        updatedAt: now,
      });
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'UPDATE_ADMIN',
        targetId: admin.email,
        targetLabel: admin.displayName.slice(0, FIELD_LIMITS.auditTargetLabelMax),
        details: `Mengubah status akses ${admin.email} menjadi ${
          nextActive ? 'Aktif' : 'Nonaktif'
        }.`.slice(0, FIELD_LIMITS.auditDetailsMax),
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: now,
      });

      await batch.commit();
      notify('success', `Status akun ${admin.email} diperbarui.`);
      await loadWorkspaceData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `adminEmails/${admin.email}`);
    }
  };

  const handleDeleteAdmin = async (admin: AdminUser) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'adminEmails', admin.email));
      const logId = generateSafeId('LOG');
      await setDoc(doc(db, 'auditLogs', logId), {
        action: 'DELETE_ADMIN',
        targetId: admin.email,
        targetLabel: admin.displayName.slice(0, FIELD_LIMITS.auditTargetLabelMax),
        details: `Menghapus hak akses administrator untuk ${admin.email}.`,
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: serverTimestamp(),
      });
      notify('success', `Hak akses ${admin.email} dihapus.`);
      await loadWorkspaceData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `adminEmails/${admin.email}`);
    }
  };

  const handleSaveSettings = async (
    nextSettings: Omit<AppSettings, 'updatedBy' | 'updatedAt'>
  ) => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      const logId = generateSafeId('LOG');

      batch.set(doc(db, 'settings', 'appConfig'), {
        ...nextSettings,
        updatedBy: user.uid,
        updatedAt: now,
      });
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'UPDATE_SETTINGS',
        targetId: 'appConfig',
        targetLabel: nextSettings.institutionName.slice(0, FIELD_LIMITS.auditTargetLabelMax),
        details: 'Memperbarui profil default instansi untuk kartu PDF dan formulir.',
        actorId: user.uid,
        actorName: (user.displayName || 'Admin').slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: (user.email || '').slice(0, FIELD_LIMITS.emailMax),
        createdAt: now,
      });

      await batch.commit();
      setSettings(nextSettings);
      notify('success', 'Profil instansi berhasil disimpan.');
      await loadWorkspaceData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/appConfig');
    }
  };

  // Public QR Verification standalone route (accessible without login; zero signature image exposure)
  if (publicVerifyMode) {
    return (
      <VerifyQrView
        initialToken={publicVerifyToken}
        isPublicMode
        onExitPublicMode={() => {
          setPublicVerifyMode(false);
          setPublicVerifyToken('');
          if (window.location.search) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 rounded-full border-2 border-emerald-800 border-t-transparent animate-spin" />
          <p className="mt-3 text-sm font-medium text-emerald-950">
            Menyiapkan sistem...
          </p>
        </div>
      </div>
    );
  }

  // Not signed in
  if (!user) {
    return (
      <AuthGate
        mode="login"
        authError={authError}
        loading={authLoading}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onOpenPublicVerify={() => setPublicVerifyMode(true)}
      />
    );
  }

  // Signed in, but email not registered as active admin/operator
  if (!userRole) {
    return (
      <AuthGate
        mode="unauthorized"
        userEmail={user.email}
        loading={false}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onOpenPublicVerify={() => setPublicVerifyMode(true)}
      />
    );
  }

  const headerMeta = PAGE_TITLES[activeTab];

  return (
    <div className="min-h-screen bg-[#F4F7F5]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        userName={user.displayName || 'Administrator'}
        userEmail={user.email || ''}
        userRole={userRole}
        onLogout={handleLogout}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top contextual header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#E2E8E4] px-4 sm:px-8 py-4 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#111C16] truncate">
                {headerMeta.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">
                {headerMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => loadWorkspaceData()}
              disabled={dataLoading}
              title="Segarkan data"
              aria-label="Segarkan data"
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>
            {activeTab !== 'create' && (
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#E7D5A3]" />
                Buat Tanda Tangan
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {activeTab === 'dashboard' && (
            <DashboardView
              signatures={signatures}
              auditLogs={auditLogs}
              loading={dataLoading}
              onNavigate={setActiveTab}
              onInspectSignature={(sig) => {
                setSelectedQrId(sig.id);
                setActiveTab('qr');
              }}
            />
          )}

          {activeTab === 'create' && (
            <CreateSignatureView
              existingCount={signatures.length}
              settings={settings}
              currentUserId={user.uid}
              currentUserName={user.displayName || 'Administrator'}
              currentUserEmail={user.email || ''}
              onSaved={() => {
                loadWorkspaceData();
              }}
              onNotify={notify}
              onGoToQr={(rec) => {
                setSelectedQrId(rec.id);
                setActiveTab('qr');
              }}
            />
          )}

          {activeTab === 'qr' && (
            <QrGeneratorView
              signatures={signatures}
              selectedId={selectedQrId}
              onSelectId={setSelectedQrId}
              settings={settings}
              userRole={userRole}
              onUpdateLogo={async (logoDataUrl) => {
                await handleSaveSettings({
                  ...settings,
                  institutionLogoUrl: logoDataUrl,
                });
              }}
              onToggleStatus={handleToggleSignatureStatus}
              onNotify={notify}
            />
          )}

          {activeTab === 'verify' && (
            <VerifyQrView
              isAdminMode
              currentUserId={user.uid}
              currentUserName={user.displayName || 'Administrator'}
              currentUserEmail={user.email || ''}
              signatures={signatures}
              onVerifiedAdminLog={() => {
                loadWorkspaceData();
              }}
            />
          )}

          {activeTab === 'database' && (
            <DatabaseView
              signatures={signatures}
              loading={dataLoading}
              userRole={userRole}
              currentUserId={user.uid}
              settings={settings}
              onEdit={handleEditSignature}
              onToggleStatus={handleToggleSignatureStatus}
              onDelete={handleDeleteSignature}
              onOpenQrView={(rec) => {
                setSelectedQrId(rec.id);
                setActiveTab('qr');
              }}
              onLogExport={handleLogExport}
              onNotify={notify}
            />
          )}

          {activeTab === 'audit' && (
            <AuditAndAccessView
              auditLogs={auditLogs}
              admins={admins}
              userRole={userRole}
              currentUserEmail={(user.email || '').toLowerCase()}
              settings={settings}
              loading={dataLoading}
              onAddAdmin={handleAddAdmin}
              onToggleAdminActive={handleToggleAdminActive}
              onDeleteAdmin={handleDeleteAdmin}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </main>
      </div>

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm no-print">
          <div
            className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-sm ${
              toast.type === 'success'
                ? 'bg-emerald-950 border-emerald-800 text-white'
                : 'bg-red-900 border-red-800 text-white'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-[#E7D5A3] shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-200 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{toast.msg}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
