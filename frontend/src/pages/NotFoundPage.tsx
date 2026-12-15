import { Link } from 'react-router-dom';
import { usePageSeo } from '../hooks/use-page-seo';

export function NotFoundPage() {
  usePageSeo({ title: 'Không tìm thấy trang', noindex: true });

  return (
    <main className="min-h-[60vh] bg-secondary-50 flex items-center justify-center px-4 py-16">
      <div className="text-center bg-white p-8 rounded-2xl shadow-xl max-w-md w-full">
        <p className="text-5xl font-bold text-primary-600 mb-4">404</p>
        <h1 className="text-2xl font-bold text-secondary-900 mb-2">Không tìm thấy trang</h1>
        <p className="text-secondary-600 mb-6">Trang bạn tìm không tồn tại hoặc đã được chuyển đi.</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="bg-primary-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-primary-700 transition-colors"
          >
            Về trang chủ
          </Link>
          <Link
            to="/products"
            className="border-2 border-secondary-200 text-secondary-700 px-6 py-3 rounded-lg font-semibold hover:border-primary-400 hover:text-primary-600 transition-colors"
          >
            Xem sản phẩm
          </Link>
        </div>
      </div>
    </main>
  );
}
