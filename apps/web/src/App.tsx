import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ErrorScreen } from './components/ErrorScreen';
import { LoadingScreen } from './components/LoadingScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AboutPage } from './pages/AboutPage';
import { AddPage } from './pages/AddPage';
import { BusinessPage } from './pages/BusinessPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { FollowingPage } from './pages/FollowingPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PeoplePage } from './pages/PeoplePage';
import { PersonPage } from './pages/PersonPage';
import { PlacesPage } from './pages/PlacesPage';
import { ProfilePage } from './pages/ProfilePage';
import { SearchPage } from './pages/SearchPage';
import { StoresPage } from './pages/StoresPage';

// Leaflet is heavy: keep it (and the map page) out of the entry chunk.
const MapPage = lazy(() =>
  import('./pages/MapPage').then((module) => ({ default: module.MapPage })),
);

function MapPageFallback() {
  return (
    <div className="map-page map-page-loading" role="status" aria-live="polite">
      <span className="map-status">
        <Loader2 size={16} className="spin" aria-hidden="true" />
        جارٍ تحميل الخريطة...
      </span>
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppRoutes() {
  const { status, error, retry } = useAuth();

  if (status === 'loading') return <LoadingScreen />;
  if (status === 'error') {
    return (
      <ErrorScreen
        message={error ?? 'تعذّر التحقق من حسابك في تلغرام.'}
        onRetry={retry}
      />
    );
  }

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="stores" element={<StoresPage />} />
          <Route path="places" element={<PlacesPage />} />
          <Route
            path="map"
            element={
              <Suspense fallback={<MapPageFallback />}>
                <MapPage />
              </Suspense>
            }
          />
          <Route path="people" element={<PeoplePage />} />
          <Route path="people/:id" element={<PersonPage />} />
          <Route path="following" element={<FollowingPage />} />
          <Route path="business/:id" element={<BusinessPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="add" element={<AddPage />} />
          <Route path="favorites" element={<FavoritesPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
