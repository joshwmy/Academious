/**
 * Routes.
 *
 * `/` is a gate: a newcomer gets the landing page, and anyone who is signed in or
 * already has interests on this device goes straight to their mix. The landing
 * page, setup, signing in and the reader sit outside the shell, because each of
 * them asks for one thing and a menu would only offer ways out. Everything but
 * the landing page and the mix is loaded when it is first needed.
 */

import { lazy, Suspense, useState, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { AppShell } from "./components/AppShell";
import { Loading } from "./components/States";
import { LibraryProvider } from "./library/LibraryProvider";
import { loadProfileDraft } from "./lib/profileStorage";
import { LandingPage } from "./pages/LandingPage";
import { LatestMixPage, OldMixPage } from "./pages/MixPage";

const MixesPage = lazy(() => import("./pages/MixesPage").then((m) => ({ default: m.MixesPage })));
const ReadPage = lazy(() => import("./pages/ReadPage").then((m) => ({ default: m.ReadPage })));
const SearchPage = lazy(() => import("./pages/SearchPage").then((m) => ({ default: m.SearchPage })));
const PaperPage = lazy(() => import("./pages/PaperPage").then((m) => ({ default: m.PaperPage })));
const SavedPage = lazy(() => import("./pages/SavedPage").then((m) => ({ default: m.SavedPage })));
const InterestsPage = lazy(() => import("./pages/InterestsPage").then((m) => ({ default: m.InterestsPage })));
const AccountPage = lazy(() => import("./pages/AccountPage").then((m) => ({ default: m.AccountPage })));
const VerifyPage = lazy(() => import("./pages/AccountPage").then((m) => ({ default: m.VerifyPage })));
const StopEmailsPage = lazy(() => import("./pages/AccountPage").then((m) => ({ default: m.StopEmailsPage })));
const SignUpPage = lazy(() => import("./pages/AuthPage").then((m) => ({ default: m.SignUpPage })));
const SignInPage = lazy(() => import("./pages/AuthPage").then((m) => ({ default: m.SignInPage })));
const WelcomePage = lazy(() => import("./pages/WelcomePage").then((m) => ({ default: m.WelcomePage })));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("./pages/TermsPage").then((m) => ({ default: m.TermsPage })));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })));

function HomeGate() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user || loadProfileDraft()) return <Navigate to="/mix" replace />;
  return <LandingPage />;
}

/**
 * Signed-in readers have no use for the sign-up and sign-in forms.
 *
 * Decided once, when the page opens, not on every render. Signing in from this
 * page sets the user while navigation to the next page is still pending (router
 * navigations are transitions, and the next page is lazily loaded), so a check
 * that re-ran would see the new user and send them on to the wrong page.
 */
function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [wasGuest, setWasGuest] = useState<boolean | null>(null);
  if (!loading && wasGuest === null) setWasGuest(user === null);
  if (wasGuest === null) return null;
  return wasGuest ? children : <Navigate to="/mix" replace />;
}

/** Old addresses, kept working for bookmarks and links in the wild. */
function Moved({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={to + search} replace />;
}

const page = (element: ReactNode) => (
  <Suspense fallback={<div className="page"><Loading label="Loading" /></div>}>{element}</Suspense>
);
const bare = (element: ReactNode) => <Suspense fallback={null}>{element}</Suspense>;

export function App() {
  return (
    <AuthProvider>
      <LibraryProvider>
        <Routes>
          <Route index element={<HomeGate />} />
          <Route path="signup" element={bare(<GuestOnly><SignUpPage /></GuestOnly>)} />
          <Route path="signin" element={bare(<GuestOnly><SignInPage /></GuestOnly>)} />
          <Route path="welcome" element={bare(<WelcomePage />)} />
          <Route path="mix/read" element={bare(<ReadPage />)} />
          <Route path="mixes/:mixId/read" element={bare(<ReadPage />)} />
          <Route element={<AppShell />}>
            <Route path="mix" element={<LatestMixPage />} />
            <Route path="mixes" element={page(<MixesPage />)} />
            <Route path="mixes/:mixId" element={<OldMixPage />} />
            <Route path="search" element={page(<SearchPage />)} />
            <Route path="papers/:paperId" element={page(<PaperPage />)} />
            <Route path="saved" element={page(<SavedPage />)} />
            <Route path="interests" element={page(<InterestsPage />)} />
            <Route path="account" element={page(<AccountPage />)} />
            <Route path="verify" element={page(<VerifyPage />)} />
            <Route path="emails/stop" element={page(<StopEmailsPage />)} />
            <Route path="privacy" element={page(<PrivacyPage />)} />
            <Route path="terms" element={page(<TermsPage />)} />
            <Route path="feed" element={<Moved to="/mix" />} />
            <Route path="profile" element={<Moved to="/interests" />} />
            <Route path="*" element={page(<NotFoundPage />)} />
          </Route>
        </Routes>
      </LibraryProvider>
    </AuthProvider>
  );
}
