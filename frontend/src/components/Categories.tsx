// components/Categories.tsx
import { Link } from 'react-router-dom';
import { useCategories } from '../hooks/useCategories';
import { handleImageError, getSafeImageUrl, optimizeImageUrl, FALLBACK_IMAGES } from '../utils/imageUtils';

export function Categories() {
  const { categories, loading, error } = useCategories();

  // Chỉ lấy categories active
  const activeCategories = categories.filter(c => c.status === 'active');

  if (loading) {
    return (
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center">Đang tải danh mục...</div>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center text-red-500">{error}</div>
        </div>
      </section>
    );
  }

  if (activeCategories.length === 0) {
    return (
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center">Chưa có danh mục nào</div>
        </div>
      </section>
    );
  }

  return (
    <section className="py-16 bg-white">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="mb-4">Danh mục sản phẩm</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {activeCategories.map((category) => {
            return (
              <Link
                key={category._id}
                to={`/products/${category.slug}`}
                className="block group bg-white border-2 border-secondary-200 hover:border-primary-500 rounded-2xl overflow-hidden transition-all hover:shadow-2xl"
              >
                {/* Image */}
                <div className="relative h-64 overflow-hidden bg-secondary-100">
                  <img
                    src={getSafeImageUrl(optimizeImageUrl(category.image, 600), FALLBACK_IMAGES.category)}
                    loading="lazy"
                    decoding="async"
                    alt={category.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    onError={(e) => handleImageError(e, FALLBACK_IMAGES.category)}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                </div>

                {/* Content */}
                <div className="p-6">
                  <h3 className="mb-3">{category.name}</h3>
                  <p className="text-secondary-600 leading-relaxed mb-4 line-clamp-3">
                    {category.description || `Sản phẩm ${category.name} chất lượng cao`}
                  </p>
                  <span className="text-primary-600 font-semibold group-hover:text-primary-700 flex items-center gap-2 group-hover:gap-3 transition-all">
                    Xem chi tiết
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}