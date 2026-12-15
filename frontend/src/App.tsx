import { lazy, Suspense, type ComponentType } from 'react';
import { Loader } from 'lucide-react';
import { BrowserRouter, Routes, Route, useParams, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { MainLayout } from './layouts/MainLayout';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Pages
import { HomePage } from './pages/HomePage';
import { ProductListPage } from './pages/ProductListPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { PolicyPage } from './pages/PolicyPage';
import { QuotePage } from './pages/QuotePage';
import { NotFoundPage } from './pages/NotFoundPage';

const CHUNK_RELOAD_KEY = 'chunk-reload-attempted';

const lazyNamed = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => {
    try {
      const module = await load();
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      return { default: module[name] };
    } catch (error) {
      if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw error;
    }
  });

const AdminLayout = lazyNamed(() => import('./layouts/AdminLayout'), 'AdminLayout');
const DashboardAdmin = lazyNamed(() => import('./pages/admin/DashboardAdmin'), 'DashboardAdmin');
const ProductsAdmin = lazyNamed(() => import('./pages/admin/ProductsAdmin'), 'ProductsAdmin');
const ProductFormPage = lazyNamed(() => import('./pages/admin/ProductFormPage'), 'ProductFormPage');
const CategoriesAdmin = lazyNamed(() => import('./pages/admin/CategoriesAdmin'), 'CategoriesAdmin');
const CategoryFormPage = lazyNamed(() => import('./pages/admin/CategoryFormPage'), 'CategoryFormPage');
const RequestsAdmin = lazyNamed(() => import('./pages/admin/RequestsAdmin'), 'RequestsAdmin');
const RequestDetailPage = lazyNamed(() => import('./pages/admin/RequestDetailPage'), 'RequestDetailPage');
const SettingsAdmin = lazyNamed(() => import('./pages/admin/SettingsAdmin'), 'SettingsAdmin');

const AdminFallback = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader className="w-8 h-8 animate-spin text-primary-600" />
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false
    }
  }
});

const ProductsPageWrapper = () => {
  const { categorySlug } = useParams<{ categorySlug: string }>();
  return <ProductListPage categorySlug={categorySlug} />;
};

const ProductDetailWrapper = () => {
  const { slug } = useParams<{ slug: string }>();
  return <ProductDetailPage key={slug} productId={slug} />;
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen">
            <Routes>
              {/* Public routes wrapped in Main Layout */}
              <Route element={<MainLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/products" element={<ProductsPageWrapper />} />
                <Route path="/products/:categorySlug" element={<ProductsPageWrapper />} />
                <Route path="/product/:slug" element={<ProductDetailWrapper />} />
                <Route path="/chinh-sach" element={<PolicyPage />} />
                <Route path="/quote" element={<QuotePage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>

              {/* Admin Routes with React Query and React Router Outlet Component */}
              <Route
                path="/admin"
                element={
                  <Suspense fallback={<AdminFallback />}>
                    <AdminLayout />
                  </Suspense>
                }
              >
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardAdmin />} />
                <Route path="products" element={<ProductsAdmin />} />
                <Route path="products/new" element={<ProductFormPage />} />
                <Route path="products/:id/edit" element={<ProductFormPage />} />
                <Route path="categories" element={<CategoriesAdmin />} />
                <Route path="categories/new" element={<CategoryFormPage />} />
                <Route path="categories/:id/edit" element={<CategoryFormPage />} />
                <Route path="requests" element={<RequestsAdmin />} />
                <Route path="requests/:id" element={<RequestDetailPage />} />
                <Route path="settings" element={<SettingsAdmin />} />
              </Route>
            </Routes>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
