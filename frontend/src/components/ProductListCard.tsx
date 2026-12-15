// ProductListCard.tsx — Card sản phẩm dùng trong trang danh sách /products
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Product } from '../types/product';
import { handleImageError, getSafeImageUrl, optimizeImageUrl, FALLBACK_IMAGES } from '../utils/imageUtils';

interface ProductListCardProps {
  product: Product;
  viewMode?: 'grid' | 'list'; // prop kept for API compatibility, layout handled by parent grid
  priority?: boolean;
}

export function ProductListCard({ product, viewMode: _viewMode, priority = false }: ProductListCardProps) {
  const hasDiscount = product.originalPrice && product.originalPrice > product.price;
  const discountPct = hasDiscount
    ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
    : 0;

  return (
    <Link
      to={`/product/${product.slug}`}
      className="block bg-white border border-secondary-200 rounded-xl overflow-hidden hover:border-primary-500 hover:shadow-xl transition-all group"
    >
      {/* Image — aspect-[4/3] + object-contain hiển thị toàn bộ sản phẩm, không bị crop */}
      <div className="relative aspect-[4/3] bg-secondary-50 overflow-hidden">
        <img
          src={getSafeImageUrl(optimizeImageUrl(product.images?.[0], 600))}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          {...(priority ? { fetchpriority: 'high' } : {})}
          alt={product.name}
          className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
          onError={(e) => handleImageError(e, FALLBACK_IMAGES.product)}
        />

        {/* Discount badge */}
        {discountPct > 0 && (
          <div className="absolute bottom-3 left-3 bg-red-500 text-white px-2.5 py-1 rounded-full text-xs font-bold">
            -{discountPct}%
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 flex flex-col gap-3">
        {/* Name — 2 dòng cố định giữ chiều cao card đồng đều */}
        <h3 className="text-base font-semibold text-secondary-900 line-clamp-2 min-h-[3rem] leading-snug">
          {product.name}
        </h3>

        {/* Price */}
        <div>
          {product.price > 0 ? (
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-xl font-bold text-primary-600">
                {product.price.toLocaleString('vi-VN')}đ
              </span>
              {hasDiscount && (
                <span className="text-sm text-secondary-400 line-through">
                  {product.originalPrice!.toLocaleString('vi-VN')}đ
                </span>
              )}
            </div>
          ) : (
            <span className="text-sm italic text-secondary-500">Liên hệ để báo giá</span>
          )}
        </div>

        {/* CTA */}
        <span className="w-full bg-primary-600 text-white py-3 rounded-lg font-semibold group-hover:bg-primary-700 transition-colors flex items-center justify-center gap-2">
          Xem chi tiết
          <ArrowRight className="w-4 h-4" />
        </span>
      </div>
    </Link>
  );
}
