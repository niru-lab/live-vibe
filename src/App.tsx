import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import { IconContext } from "@phosphor-icons/react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SwipeBackProvider } from "@/components/layout/SwipeBackProvider";
import { OnboardingGate } from "@/components/auth/OnboardingGate";
import { AuthUrlHandler } from "@/components/auth/AuthUrlHandler";
import { ProtectedRoute, RoleRoute } from "@/components/auth/RouteGuards";
import { isBusinessOpen, showWebComingSoon } from "@/lib/businessLaunch";
import WebComingSoon from "./pages/site/WebComingSoon";
import { ReferralCapture } from "@/components/referral/ReferralCapture";
import Feed from "./pages/Feed";
import Welcome from "./pages/Welcome";
import RolePicker from "./pages/RolePicker";
import Auth from "./pages/Auth";
import Register from "./pages/Register";
import Verify from "./pages/Verify";
import ResetPassword from "./pages/ResetPassword";
import Onboarding from "./pages/Onboarding";
import OnboardingVenue from "./pages/OnboardingVenue";
import AuthCallback from "./pages/AuthCallback";
import Discover from "./pages/Discover";
import Events from "./pages/Events";
import VenueDashboard from "./pages/VenueDashboard";
import DashboardComingSoon from "./pages/DashboardComingSoon";
import AdminVenues from "./pages/AdminVenues";
import AdminReports from "./pages/AdminReports";
import { PushPrimer } from "@/components/push/PushPrimer";
import { LocationGate } from "@/components/location/LocationGate";
import { PushBridge } from "@/components/push/PushBridge";
import { OnSiteLocationDialogs } from "@/components/location/OnSiteLocationDialogs";
import { NativeAuthBridge } from "@/components/auth/NativeAuthBridge";
import NativeAuth from "./pages/NativeAuth";
import AppTour from "@/components/onboarding/AppTour";
import VenueProfile from "./pages/VenueProfile";
import CreateEvent from "./pages/CreateEvent";
import CreatePost from "./pages/CreatePost";
import CreateCarousel from "./pages/CreateCarousel";
import Profile from "./pages/Profile";
import UserProfile from "./pages/UserProfile";
import EventDetail from "./pages/EventDetail";
import Messages from "./pages/Messages";
import Roomz from "./pages/Roomz";
import CreateRoom from "./pages/CreateRoom";
import RoomDetail from "./pages/RoomDetail";
import NotFound from "./pages/NotFound";
import Impressum from "./pages/legal/Impressum";
import Support from "./pages/legal/Support";
import Beta from "./pages/Beta";
import CounterStampPage from "./pages/CounterStampPage";
import Landing from "./pages/site/Landing";
import Company from "./pages/site/Company";
import { BlogIndex, BlogPostPage } from "./pages/site/Blog";
import { isNativeApp } from "@/lib/nativeSocialSignIn";
import Unsubscribe from "./pages/Unsubscribe";
import Datenschutz from "./pages/legal/Datenschutz";
import AGB from "./pages/legal/AGB";
import Community from "./pages/legal/Community";
import KontoLoeschen from "./pages/legal/KontoLoeschen";
import BlockedUsers from "./pages/BlockedUsers";
import Cards from "./pages/Cards";
import Deals from "./pages/Deals";
import Reviews from "./pages/Reviews";
import ScanDeals from "./pages/ScanDeals";

// Feyrn for Business: website-only area, loaded separately from the guest app.
const BusinessLanding = lazy(() => import("./pages/business/BusinessLanding"));
const BusinessLayout = lazy(() => import("./components/business/BusinessLayout"));
const BusinessPlans = lazy(() => import("./pages/business/BusinessPlans"));
const BusinessDashboard = lazy(() => import("./pages/business/BusinessDashboard"));
const BusinessAds = lazy(() => import("./pages/business/BusinessAds"));
const BusinessStampCard = lazy(() => import("./pages/business/BusinessStampCard"));
const BusinessCheckoutReturn = lazy(() => import("./pages/business/BusinessCheckoutReturn"));
const BusinessUnderConstruction = lazy(() => import("./pages/business/BusinessUnderConstruction"));
// Until launch, published hosts see the under-construction page; previews stay open.
// feyrn.de in a browser shows the public showcase; the native app keeps its sign-in screen at "/".
const HomeRoute = () => (isNativeApp() ? <Welcome /> : <Landing />);
const BusinessGate = () => (isBusinessOpen() ? <Outlet /> : <BusinessUnderConstruction />);
// Until launch, browsers on published hosts see "bald verfügbar" + beta link; the native app and previews stay open.
const WebGate = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  return showWebComingSoon(pathname, window.location.hostname, isNativeApp()) ? <WebComingSoon /> : <>{children}</>;
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
      staleTime: 30_000,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <IconContext.Provider value={{ weight: "thin", size: 24 }}>
      <ThemeProvider defaultTheme="light" storageKey="feyrn-theme">
        <AuthProvider>
          <TooltipProvider>
            <ErrorBoundary>
              <OfflineBanner />
              <Toaster />
              <Sonner />
              <BrowserRouter>
                <SwipeBackProvider />
                <AuthUrlHandler />
                <OnboardingGate />
                <ReferralCapture />
                <PushPrimer />
                <PushBridge />
                <NativeAuthBridge />
                <LocationGate />
                <OnSiteLocationDialogs />
                <AppTour />
                <Suspense fallback={null}>
                <WebGate>
                <Routes>
                  {/* Public */}
                  <Route path="/" element={<HomeRoute />} />
                  <Route path="/unternehmen" element={<Company />} />
                  <Route path="/blog" element={<BlogIndex />} />
                  <Route path="/blog/:slug" element={<BlogPostPage />} />
                  <Route path="/welcome" element={<Welcome />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/auth/legacy" element={<Welcome />} />
                  <Route path="/register" element={<Register />} />
                  <Route path="/verify" element={<Verify />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/auth/callback" element={<AuthCallback />} />
                  <Route path="/impressum" element={<Impressum />} />
                  <Route path="/support" element={<Support />} />
                  <Route path="/beta" element={<Beta />} />
                  <Route path="/s/:token" element={<CounterStampPage />} />
                  <Route path="/unsubscribe" element={<Unsubscribe />} />
                  <Route path="/datenschutz" element={<Datenschutz />} />
                  <Route path="/agb" element={<AGB />} />
                  <Route path="/community" element={<Community />} />
                  <Route path="/konto-loeschen" element={<KontoLoeschen />} />
                  <Route path="/native-auth" element={<NativeAuth />} />
                  <Route element={<BusinessGate />}>
                    <Route path="/business" element={<BusinessLanding />} />
                    <Route element={<ProtectedRoute />}>
                      <Route element={<BusinessLayout />}>
                        <Route path="/business/plans" element={<BusinessPlans />} />
                        <Route path="/business/dashboard" element={<BusinessDashboard />} />
                        <Route path="/business/ads" element={<BusinessAds />} />
                        <Route path="/business/stamps" element={<BusinessStampCard />} />
                        <Route path="/business/checkout/return" element={<BusinessCheckoutReturn />} />
                      </Route>
                    </Route>
                    <Route path="/business/*" element={<Navigate to="/business" replace />} />
                  </Route>

                  {/* Signed-in only */}
                  <Route element={<ProtectedRoute />}>
                    <Route path="/role" element={<RolePicker />} />
                    <Route path="/onboarding/start" element={<Navigate to="/role" replace />} />
                    <Route path="/onboarding/venue" element={<Navigate to="/onboarding-venue" replace />} />
                    <Route path="/onboarding" element={<Onboarding />} />
                    <Route path="/onboarding-venue" element={<OnboardingVenue />} />
                    <Route path="/feed" element={<Feed />} />
                    <Route path="/profile/:username" element={<UserProfile />} />
                    <Route path="/u/:username" element={<UserProfile />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/discover" element={<Discover />} />
                    <Route path="/map" element={<Discover />} />
                    <Route path="/events" element={<Events />} />
                    <Route path="/events/create" element={<CreateEvent />} />
                    <Route path="/events/:id" element={<EventDetail />} />
                    <Route path="/venues/:id" element={<VenueProfile />} />
                    <Route path="/create" element={<CreatePost />} />
                    <Route path="/create/carousel" element={<CreateCarousel />} />
                    <Route path="/messages" element={<Messages />} />
                    <Route path="/cards" element={<Cards />} />
                    <Route path="/deals" element={<Deals />} />
                    <Route path="/reviews" element={<Reviews />} />
                    <Route path="/scan" element={<ScanDeals />} />
                    <Route path="/cards/received" element={<Cards />} />
                    <Route path="/roomz" element={<Roomz />} />
                    <Route path="/roomz/create" element={<CreateRoom />} />
                    <Route path="/roomz/:id" element={<RoomDetail />} />
                    <Route path="/settings/privacy/blocked" element={<BlockedUsers />} />

                    <Route element={<RoleRoute roles={["admin"]} />}>
                      <Route path="/admin/venues" element={<AdminVenues />} />
                      <Route path="/admin/reports" element={<AdminReports />} />
                    </Route>
                    <Route element={<RoleRoute roles={["venue_owner"]} />}>
                      <Route path="/venue/dashboard" element={<DashboardComingSoon />} />
                      <Route path="/venue" element={<VenueDashboard />} />
                      <Route path="/dashboard" element={<VenueDashboard />} />
                    </Route>
                  </Route>

                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </WebGate>
                </Suspense>
              </BrowserRouter>
            </ErrorBoundary>
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </IconContext.Provider>
  </QueryClientProvider>
);

export default App;
