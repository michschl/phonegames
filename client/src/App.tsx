import { useEffect } from 'react';
import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider, ScrollRestoration } from 'react-router';
import { Backdrop, TabBar, Toaster, useTrail } from './components/Layout.tsx';
import { UpdateHint, useAutoUpdate } from './components/UpdateHint.tsx';
import { EmptyState } from './components/ui.tsx';
import { setHapticsEnabled } from './lib/device.ts';
import { hasAccess, needsTerms, refreshSession } from './lib/session.ts';
import { startSyncEngine, syncNow } from './lib/sync.ts';
import { Protected } from './components/SettingsLock.tsx';
import { watchLock } from './lib/lock.ts';
import { AccountPage } from './pages/AccountPage.tsx';
import { FamilyMemberPage } from './pages/FamilyPages.tsx';
import { LoginPage, RegisterPage, SubscribePage, TermsPage, WelcomePage } from './pages/AuthPages.tsx';
import { DiscoverPage } from './pages/DiscoverPage.tsx';
import { GamePlayPage, GameSetupPage } from './pages/GamePages.tsx';
import { LearnHubPage, LearnPlayPage, StackLearnPage } from './pages/LearnPages.tsx';
import { GroupEditPage, GroupsPage } from './pages/GroupsPage.tsx';
import { NewStackPage, StackEditPage } from './pages/StackPages.tsx';
import { RewardsPage } from './pages/RewardsPage.tsx';
import { SoloGamePage, SoloHubPage } from './pages/SoloPages.tsx';
import { ArenaGamePage, ArenaHubPage } from './pages/ArenaPages.tsx';
import { SharePage } from './pages/SharePage.tsx';
import { LegalPage } from './legal/LegalPages.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { useAuth } from './store/auth.ts';
import { useSettings } from './store/settings.ts';

function Root() {
  const haptics = useSettings((s) => s.haptics);

  useEffect(() => {
    startSyncEngine();
    watchLock();
    void refreshSession().then(() => syncNow());
  }, []);

  useEffect(() => setHapticsEnabled(haptics), [haptics]);
  useAutoUpdate();
  useTrail();

  return (
    <>
      <Backdrop />
      <Outlet />
      <Toaster before={<UpdateHint />} />
      {/* A new page starts at its top; «Zurück» returns to where the list was left. */}
      <ScrollRestoration />
    </>
  );
}

/** Signed in with access to the app – a paid account without a running subscription gets «Abo». */
function RequireAuth() {
  const user = useAuth((s) => s.user);
  if (!user) return <Navigate to="/willkommen" replace />;
  if (needsTerms(user)) return <Navigate to="/bedingungen" replace />;
  return hasAccess(user) ? <Outlet /> : <Navigate to="/abo" replace />;
}

/** Signed in and agreed to the terms, with or without subscription (the subscription page itself). */
function RequireUser() {
  const user = useAuth((s) => s.user);
  if (!user) return <Navigate to="/willkommen" replace />;
  return needsTerms(user) ? <Navigate to="/bedingungen" replace /> : <Outlet />;
}

/** Signed in, nothing else (agreeing to the terms). */
function RequireSignedIn() {
  const user = useAuth((s) => s.user);
  return user ? <Outlet /> : <Navigate to="/willkommen" replace />;
}

function PublicOnly() {
  const user = useAuth((s) => s.user);
  return user ? <Navigate to="/" replace /> : <Outlet />;
}

function TabsLayout() {
  return (
    <div className="tabs-layout">
      <Outlet />
      <TabBar />
    </div>
  );
}

/** Shown instead of a white screen if something goes wrong while rendering. */
function ErrorPage() {
  return (
    <main className="page">
      <Backdrop />
      <div className="page__content">
        <EmptyState
          mascot="oops"
          emoji="🧯"
          level={1}
          title="Ups, da ist etwas explodiert"
          text="Keine Sorge, deine Daten sind gespeichert. Lade die App neu, um weiterzumachen."
          action={
            <button type="button" className="btn btn--primary btn--lg" onClick={() => window.location.assign('/')}>
              <span>Neu laden</span>
            </button>
          }
        />
      </div>
    </main>
  );
}

function NotFound() {
  return (
    <main className="page">
      <div className="page__content">
        <EmptyState
          mascot="wow"
          emoji="🛸"
          level={1}
          title="Hier ist nichts"
          text="Diese Seite gibt es nicht."
          action={
            <Link to="/" className="btn btn--primary">
              <span>Zur Startseite</span>
            </Link>
          }
        />
      </div>
    </main>
  );
}

/*
 * The pages of «Aufgaben» come in a package of their own, loaded when one of them is opened first: with the
 * library of diagrams and maps they are large, and many families only play.
 */
type TaskPage = keyof typeof import('./pages/TaskPages.tsx');
type SolvePageName = keyof typeof import('./pages/TaskSolvePages.tsx');
const taskPage = (name: TaskPage) => () => import('./pages/TaskPages.tsx').then((pages) => ({ Component: pages[name] as () => React.JSX.Element }));
const solvePage = (name: SolvePageName) => () => import('./pages/TaskSolvePages.tsx').then((pages) => ({ Component: pages[name] as () => React.JSX.Element }));

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    // Shown for a moment when the app is opened right on a page that is loaded later.
    hydrateFallbackElement: <Backdrop />,
    children: [
      {
        element: <PublicOnly />,
        children: [
          { path: '/willkommen', element: <WelcomePage /> },
          { path: '/anmelden', element: <LoginPage /> },
          { path: '/registrieren', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireSignedIn />,
        children: [{ path: '/bedingungen', element: <TermsPage /> }],
      },
      {
        element: <RequireUser />,
        children: [{ path: '/abo', element: <SubscribePage /> }],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <TabsLayout />,
            children: [
              { path: '/', element: <HomePage /> },
              { path: '/allein', element: <SoloHubPage /> },
              { path: '/arena', element: <ArenaHubPage /> },
              { path: '/lernen', element: <LearnHubPage /> },
              { path: '/lernen/aufgaben', lazy: taskPage('TasksHubPage') },
              { path: '/entdecken', element: <DiscoverPage /> },
              { path: '/gruppen', element: <GroupsPage /> },
              // The settings are protected: passkey, PIN or the password of the account.
              {
                path: '/konto',
                element: (
                  <Protected title="Einstellungen">
                    <AccountPage />
                  </Protected>
                ),
              },
            ],
          },
          { path: '/gruppen/:groupId', element: <GroupEditPage /> },
          {
            path: '/belohnungen',
            element: (
              <Protected title="Belohnungen" back="/konto">
                <RewardsPage />
              </Protected>
            ),
          },
          {
            path: '/familie/:memberId',
            element: (
              <Protected title="Familie" back="/konto">
                <FamilyMemberPage />
              </Protected>
            ),
          },
          { path: '/familie', element: <Navigate to="/konto" replace /> },
          { path: '/allein/:gameId', element: <SoloGamePage /> },
          { path: '/arena/:gameId', element: <ArenaGamePage /> },
          // The stack list moved into the «Lernen» tab.
          { path: '/stapel', element: <Navigate to="/lernen" replace /> },
          { path: '/stapel/neu', element: <NewStackPage /> },
          { path: '/stapel/:stackId', element: <StackEditPage /> },
          { path: '/spiel/:gameId', element: <GameSetupPage /> },
          { path: '/spiel/:gameId/los', element: <GamePlayPage /> },
          { path: '/lernen/:stackId', element: <StackLearnPage /> },
          { path: '/aufgaben/neu', lazy: taskPage('NewTopicPage') },
          { path: '/aufgaben/:topicId', lazy: taskPage('TopicPage') },
          { path: '/aufgaben/:topicId/bearbeiten', lazy: taskPage('TopicEditPage') },
          { path: '/aufgaben/:topicId/unterlage', lazy: taskPage('NewDocumentPage') },
          { path: '/aufgaben/:topicId/:docId', lazy: taskPage('DocumentPage') },
          { path: '/aufgaben/:topicId/:docId/loesen', lazy: solvePage('SolvePage') },
          { path: '/aufgaben/:topicId/:docId/ergebnis', lazy: solvePage('PaperResultPage') },
          { path: '/lernen/:stackId/:mode', element: <LearnPlayPage /> },
        ],
      },
      // Shared learning stacks: for signed-in visitors and as an invitation for new ones.
      { path: '/s/:shareId', element: <SharePage /> },
      // Legal texts: public, with or without an account.
      { path: '/impressum', element: <LegalPage doc="impressum" /> },
      { path: '/agb', element: <LegalPage doc="agb" /> },
      { path: '/datenschutz', element: <LegalPage doc="datenschutz" /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
