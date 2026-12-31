import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CheckCircle2, Loader2, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { AdminView } from './components/AdminView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { NewRequestView } from './components/NewRequestView';
import { RequestDetailModal } from './components/RequestDetailModal';
import { UserDashboard } from './components/UserDashboard';
import { fetchServerSession } from './lib/api';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  type UserDirectoryEntry,
  type VerificationRecord,
} from './utils/verification';

type ActiveRoute = 'dashboard' | 'new' | 'admin';

function mapVerificationDoc(id: string, data: Record<string, unknown>): VerificationRecord {
  const ts = (val: unknown): Date | null => {
    if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate();
    }
    return null;
  };
  return {
    id,
    referenceCode: String(data.referenceCode || ''),
    userId: String(data.userId || ''),
    applicantName: String(data.applicantName || ''),
    applicantEmail: String(data.applicantEmail || ''),
    documentType: (data.documentType || 'Passport') as VerificationRecord['documentType'],
    documentId: String(data.documentId || ''),
    documentName: String(data.documentName || ''),
    documentMimeType: (data.documentMimeType || 'application/pdf') as VerificationRecord['documentMimeType'],
    documentSizeBytes: Number(data.documentSizeBytes || 0),
    documentSha256: String(data.documentSha256 || ''),
    applicantNotes: String(data.applicantNotes || ''),
    status: (data.status || 'Pending') as VerificationRecord['status'],
    adminRemarks: String(data.adminRemarks || ''),
    reviewedByEmail: String(data.reviewedByEmail || ''),
    submittedAt: ts(data.submittedAt),
    updatedAt: ts(data.updatedAt),
    reviewedAt: ts(data.reviewedAt),
  };
}

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [serverAdminAuthorized, setServerAdminAuthorized] = useState(false);
  const [route, setRoute] = useState<ActiveRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [userRecords, setUserRecords] = useState<VerificationRecord[]>([]);
  const [userLoading, setUserLoading] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  const [adminRecords, setAdminRecords] = useState<VerificationRecord[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserDirectoryEntry[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const [selectedRecord, setSelectedRecord] = useState<VerificationRecord | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const syncUserProfile = useCallback(async (firebaseUser: User) => {
    const email = firebaseUser.email;
    if (!email || !firebaseUser.emailVerified) return;

    const profileRef = doc(db, 'users', firebaseUser.uid);
    const displayName = (firebaseUser.displayName || email.split('@')[0] || 'Applicant').slice(0, 100);
    const photoURL = firebaseUser.photoURL && firebaseUser.photoURL.length <= 500
      ? firebaseUser.photoURL
      : undefined;

    try {
      const existing = await getDoc(profileRef);
      if (!existing.exists()) {
        const payload: Record<string, unknown> = {
          uid: firebaseUser.uid,
          email,
          displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (photoURL) payload.photoURL = photoURL;
        await setDoc(profileRef, payload);
      } else {
        const updatePayload: Record<string, unknown> = {
          displayName,
          updatedAt: serverTimestamp(),
        };
        if (photoURL) updatePayload.photoURL = photoURL;
        await updateDoc(profileRef, updatePayload);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
    }
  }, []);

  const loadUserRecords = useCallback(async (uid: string) => {
    setUserLoading(true);
    setUserError(null);
    const path = 'verifications';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
      const mapped = snap.docs
        .map((d) => mapVerificationDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.submittedAt?.getTime() || 0) - (a.submittedAt?.getTime() || 0));
      setUserRecords(mapped);
    } catch (err) {
      setUserError('Could not load your submission history.');
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setUserLoading(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    setAdminLoading(true);
    setAdminError(null);
    try {
      const reqQuery = query(
        collection(db, 'verifications'),
        orderBy('submittedAt', 'desc'),
        limit(150)
      );
      const usersQuery = query(
        collection(db, 'users'),
        orderBy('createdAt', 'desc'),
        limit(150)
      );
      const [reqSnap, usersSnap] = await Promise.all([
        getDocs(reqQuery),
        getDocs(usersQuery),
      ]);

      setAdminRecords(
        reqSnap.docs.map((d) => mapVerificationDoc(d.id, d.data() as Record<string, unknown>))
      );
      setAdminUsers(
        usersSnap.docs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            email: String(data.email || ''),
            displayName: String(data.displayName || 'Applicant'),
            photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : null,
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : null,
          };
        })
      );
    } catch (err) {
      setAdminError('Could not load admin review data.');
      handleFirestoreError(err, OperationType.LIST, 'verifications');
    } finally {
      setAdminLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setSelectedRecord(null);
      setSuccessBanner(null);

      if (!nextUser) {
        setIsAdmin(false);
        setServerAdminAuthorized(false);
        setUserRecords([]);
        setAdminRecords([]);
        setAdminUsers([]);
        setRoute('dashboard');
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        setAuthError('Please use a Google account with a verified email address.');
        setAuthReady(true);
        return;
      }

      setAuthError(null);

      // Sync profile & verify admin role
      let firestoreAdmin =
        (nextUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
      let serverAdmin = firestoreAdmin;

      try {
        await syncUserProfile(nextUser);
      } catch {
        // ErrorBoundary handles fatal permission issues if surfaced
      }

      if (!firestoreAdmin) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
          firestoreAdmin = adminDoc.exists();
        } catch {
          firestoreAdmin = false;
        }
      }

      try {
        const session = await fetchServerSession();
        serverAdmin = session.isAdmin;
      } catch {
        // Keep conservative server flag if backend session check fails transiently
      }

      setIsAdmin(firestoreAdmin);
      setServerAdminAuthorized(serverAdmin);
      setAuthReady(true);

      void loadUserRecords(nextUser.uid);
      if (firestoreAdmin) {
        void loadAdminData();
      }
    });

    return unsubscribe;
  }, [loadAdminData, loadUserRecords, syncUserProfile]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the sign-in popup. Allow popups for this site and try again.');
      } else {
        setAuthError('Sign-in failed. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOut(auth);
  };

  const handleSubmitted = async (referenceCode: string) => {
    setRoute('dashboard');
    setSuccessBanner(`Request ${referenceCode} submitted. It is now Pending review.`);
    if (user) {
      await loadUserRecords(user.uid);
    }
    if (isAdmin) {
      await loadAdminData();
    }
  };

  const navTo = (next: ActiveRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => navTo('dashboard')}
            className="text-lg font-bold tracking-tight text-slate-900 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            ClearPass ID
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          {user && authReady ? (
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Primary navigation">
              <button
                type="button"
                onClick={() => navTo('dashboard')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  route === 'dashboard' ? 'text-blue-700 font-semibold' : 'hover:text-slate-900'
                }`}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => navTo('new')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  route === 'new' ? 'text-blue-700 font-semibold' : 'hover:text-slate-900'
                }`}
              >
                New Request
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navTo('admin')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    route === 'admin' ? 'text-blue-700 font-semibold' : 'hover:text-slate-900'
                  }`}
                >
                  Admin Review
                </button>
              )}
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Page sections">
              <a href="#how-it-works" className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors">
                How It Works
              </a>
              <a href="#security" className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors">
                Security
              </a>
            </nav>
          )}

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                  className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                  aria-label="Toggle navigation menu"
                  aria-expanded={mobileMenuOpen}
                >
                  {mobileMenuOpen ? (
                    <X className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Menu className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {signingIn ? 'Signing in...' : 'Sign in'}
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {user && mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3">
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => navTo('dashboard')}
                className={`text-left py-2 text-sm font-medium cursor-pointer ${
                  route === 'dashboard' ? 'text-blue-700 font-semibold' : 'text-slate-700'
                }`}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => navTo('new')}
                className={`text-left py-2 text-sm font-medium cursor-pointer ${
                  route === 'new' ? 'text-blue-700 font-semibold' : 'text-slate-700'
                }`}
              >
                New Request
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navTo('admin')}
                  className={`text-left py-2 text-sm font-medium cursor-pointer ${
                    route === 'admin' ? 'text-blue-700 font-semibold' : 'text-slate-700'
                  }`}
                >
                  Admin Review
                </button>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-2 pt-3 border-t border-slate-200 flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {!authReady ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
            <p className="text-sm font-medium">Checking session...</p>
          </div>
        ) : !user ? (
          <LandingView
            onSignIn={handleSignIn}
            signingIn={signingIn}
            authError={authError}
          />
        ) : (
          <>
            {successBanner && (
              <div className="max-w-7xl mx-auto px-6 lg:px-10 pt-6">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span>{successBanner}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSuccessBanner(null)}
                    aria-label="Dismiss confirmation"
                    className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {route === 'dashboard' && (
              <UserDashboard
                records={userRecords}
                loading={userLoading}
                error={userError}
                onNewRequest={() => navTo('new')}
                onSelectRecord={(rec) => setSelectedRecord(rec)}
              />
            )}

            {route === 'new' && (
              <NewRequestView
                userId={user.uid}
                userEmail={user.email || ''}
                defaultName={user.displayName || ''}
                onBack={() => navTo('dashboard')}
                onSubmitted={handleSubmitted}
              />
            )}

            {route === 'admin' && isAdmin && (
              <AdminView
                records={adminRecords}
                users={adminUsers}
                adminUid={user.uid}
                adminEmail={user.email || ''}
                serverAdminAuthorized={serverAdminAuthorized}
                loading={adminLoading}
                error={adminError}
                onRefresh={async () => {
                  await Promise.all([loadAdminData(), loadUserRecords(user.uid)]);
                }}
              />
            )}

            {route === 'admin' && !isAdmin && (
              <div className="max-w-xl mx-auto px-6 py-20 text-center">
                <ShieldCheck className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h1 className="mt-4 text-xl font-semibold text-slate-900">Admin access required</h1>
                <p className="mt-2 text-sm text-slate-600">
                  This review area is restricted to authorized administrators.
                </p>
                <button
                  type="button"
                  onClick={() => navTo('dashboard')}
                  className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Return to dashboard
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Detail Modal */}
      {selectedRecord && (
        <RequestDetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
        />
      )}

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} ClearPass ID · Secure document verification</p>
          <p>
            Signed in protection ·{' '}
            {user ? `Account: ${user.email}` : 'Private cloud review workflow'}
          </p>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
