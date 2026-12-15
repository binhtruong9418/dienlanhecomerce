import { useState, useEffect } from 'react';
import { Link, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { FilterSidebar } from '../components/FilterSidebar';
import { ProductListCard } from '../components/ProductListCard';
import { Filter, Grid, List, ArrowLeft, Loader } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import { useCategories } from '../hooks/useCategories';
import { usePageSeo, parsePageParam } from '../hooks/use-page-seo';
import { ProductFilters } from '../types/product';

interface ProductListPageProps {
  categorySlug?: string;
}

const PAGE_LINK_CLASS = 'min-h-[44px] min-w-[44px] px-4 py-2 rounded-lg border-2 font-medium transition-colors text-sm inline-flex items-center justify-center';
const PAGE_IDLE_CLASS = 'border-secondary-200 bg-white text-secondary-700 hover:border-primary-500 hover:text-primary-600';
const PAGE_ACTIVE_CLASS = 'border-primary-600 bg-primary-600 text-white';
const PAGE_DISABLED_CLASS = 'border-secondary-200 bg-white text-secondary-700 opacity-40 cursor-not-allowed';

export function ProductListPage({ categorySlug }: ProductListPageProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchParams, setSearchParams] = useSearchParams();
  const searchKeyword = searchParams.get('q') || undefined;
  const currentPage = parsePageParam(searchParams.get('page'));
  const navigationType = useNavigationType();
  const navigate = useNavigate();

  const { categories, loading: categoriesLoading, error: categoriesError } = useCategories();

  const activeCategory = categorySlug
    ? categories.find(c => c.slug === categorySlug || c.oldSlugs?.includes(categorySlug))
    : null;
  const canonicalCategorySlug = activeCategory && activeCategory.slug !== categorySlug ? activeCategory.slug : null;
  const unknownCategory = !!categorySlug && !categoriesLoading && !categoriesError && !activeCategory;
  const listTitle = activeCategory?.name || 'Tất cả sản phẩm';

  useEffect(() => {
    if (canonicalCategorySlug) {
      navigate({ pathname: `/products/${canonicalCategorySlug}`, search: searchParams.toString() }, { replace: true });
    }
  }, [canonicalCategorySlug, navigate, searchParams]);

  usePageSeo({
    title: searchKeyword
      ? `Tìm kiếm "${searchKeyword}"`
      : currentPage > 1 ? `${listTitle} - Trang ${currentPage}` : listTitle,
    description: activeCategory?.description || `Danh sách ${listTitle.toLowerCase()} chính hãng, giá tốt, tư vấn và báo giá nhanh.`,
    noindex: !!searchKeyword || unknownCategory,
  });

  const {
    products,
    loading,
    error,
    total,
    page,
    totalPages,
    filters,
    updateFilters,
  } = useProducts({
    ...(categorySlug ? { category: categorySlug } : {}),
    ...(searchKeyword ? { search: searchKeyword } : {})
  }, currentPage);

  // When categorySlug or search URL navigation changes, update filters
  useEffect(() => {
    updateFilters({
      category: categorySlug || undefined,
      search: searchKeyword || undefined
    });
  }, [categorySlug, searchKeyword]);

  useEffect(() => {
    if (navigationType !== 'REPLACE') window.scrollTo(0, 0);
  }, [currentPage]);

  useEffect(() => {
    if (!loading && !error && currentPage > totalPages) resetPage();
  }, [loading, error, currentPage, totalPages]);

  const resetPage = () => {
    if (!searchParams.has('page')) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('page');
      return next;
    }, { replace: true });
  };

  const handleFilterChange = (newFilters: Partial<ProductFilters>) => {
    updateFilters(newFilters);
    resetPage();
  };

  const pageSearch = (targetPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (targetPage > 1) next.set('page', String(targetPage));
    else next.delete('page');
    const query = next.toString();
    return query ? `?${query}` : '';
  };

  const handleSortChange = (value: string) => {
    switch (value) {
      case 'price-asc':
        handleFilterChange({ sortBy: 'price', sortOrder: 'asc' });
        break;
      case 'price-desc':
        handleFilterChange({ sortBy: 'price', sortOrder: 'desc' });
        break;
      case 'name':
        handleFilterChange({ sortBy: 'name', sortOrder: 'asc' });
        break;
      case 'newest':
        handleFilterChange({ sortBy: 'createdAt', sortOrder: 'desc' });
        break;
      default:
        handleFilterChange({ sortBy: 'views', sortOrder: 'desc' });
    }
  };

  return (
    <div className="min-h-screen bg-secondary-50">
      {/* Breadcrumb & Header */}
      <div className="bg-white border-b border-secondary-200">
        <div className="container mx-auto px-4 py-6">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-sm text-secondary-600 mb-4 flex-wrap">
            <Link
              to="/"
              className="hover:text-primary-600 flex items-center gap-2 min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              Trang chủ
            </Link>
            <span>/</span>
            {activeCategory ? (
              <>
                <Link to="/products" className="hover:text-primary-600">Sản phẩm</Link>
                <span>/</span>
                <span className="text-secondary-900 font-medium">{activeCategory.name}</span>
              </>
            ) : (
              <span className="text-secondary-900 font-medium">Sản phẩm</span>
            )}
          </div>

          {/* Page Title & Controls — stacked on mobile, row from md */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="min-w-0">
              <h1 className="mb-2 truncate">
                {searchKeyword
                  ? `Kết quả tìm kiếm cho "${searchKeyword}"`
                  : (activeCategory ? activeCategory.name : 'Tất cả sản phẩm')}
              </h1>
              {!searchKeyword && activeCategory?.description && (
                <p className="text-secondary-700 mb-2 max-w-3xl whitespace-pre-line">{activeCategory.description}</p>
              )}
              <p className="text-secondary-600 text-sm">Tìm thấy {total} sản phẩm</p>
            </div>

            {/* Controls row — flex-wrap so items drop to next line before overflowing */}
            <div className="flex items-center gap-3 flex-wrap">
              {/* Sort select — constrained width on small screens */}
              <select
                onChange={(e) => handleSortChange(e.target.value)}
                className="flex-1 min-w-0 sm:flex-none px-3 py-2 text-sm border-2 border-secondary-200 rounded-lg focus:border-primary-500 focus:outline-none bg-white min-h-[44px]"
                defaultValue="popular"
              >
                <option value="popular">Phổ biến nhất</option>
                <option value="newest">Mới nhất</option>
                <option value="price-asc">Giá thấp đến cao</option>
                <option value="price-desc">Giá cao đến thấp</option>
                <option value="name">Tên A-Z</option>
              </select>

              {/* View Mode toggle — Desktop only */}
              <div className="hidden md:flex border-2 border-secondary-200 rounded-lg overflow-hidden">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-2 min-h-[44px] min-w-[44px] flex items-center justify-center ${
                    viewMode === 'grid'
                      ? 'bg-primary-600 text-white'
                      : 'bg-white text-secondary-600 hover:bg-secondary-50'
                  }`}
                >
                  <Grid className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-2 min-h-[44px] min-w-[44px] flex items-center justify-center ${
                    viewMode === 'list'
                      ? 'bg-primary-600 text-white'
                      : 'bg-white text-secondary-600 hover:bg-secondary-50'
                  }`}
                >
                  <List className="w-5 h-5" />
                </button>
              </div>

              {/* Filter Button — Mobile only, min-h for touch target */}
              <button
                onClick={() => setFilterOpen(true)}
                className="lg:hidden flex items-center gap-2 px-4 py-2 min-h-[44px] bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
              >
                <Filter className="w-4 h-4" />
                Lọc
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        <div className="flex gap-6">
          {/* Sidebar Filter - Desktop */}
          <FilterSidebar
            filters={filters}
            onFilterChange={handleFilterChange}
          />

          {/* Mobile Filter Drawer */}
          <FilterSidebar
            isOpen={filterOpen}
            onClose={() => setFilterOpen(false)}
            isMobile={true}
            filters={filters}
            onFilterChange={handleFilterChange}
          />

          {/* Product Grid */}
          <div className="flex-1 min-w-0">
            {loading ? (
              <div className="flex justify-center items-center h-64">
                <Loader className="w-8 h-8 animate-spin text-primary-600" />
              </div>
            ) : products.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-xl border border-secondary-200">
                <p className="text-secondary-600">Không tìm thấy sản phẩm nào</p>
              </div>
            ) : (
              <>
                {/* Grid: 1 col mobile → 2 col sm → 3 col lg → 4 col xl (grid mode only) */}
                <div className={`grid ${
                  viewMode === 'grid'
                    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                    : 'grid-cols-1'
                } gap-6`}>
                  {products.map((product, index) => (
                    <ProductListCard
                      key={product._id}
                      product={product}
                      viewMode={viewMode}
                      priority={index < 4}
                    />
                  ))}
                </div>

                {/* Pagination — centered, wrapped for narrow viewports */}
                {totalPages > 1 && (
                  <div className="mt-12 flex justify-center">
                    <nav aria-label="Phân trang" className="flex flex-wrap justify-center gap-2">
                      {page > 1 ? (
                        <Link to={{ search: pageSearch(page - 1) }} rel="prev" aria-label="Trang trước" className={`${PAGE_LINK_CLASS} ${PAGE_IDLE_CLASS}`}>
                          &laquo;
                        </Link>
                      ) : (
                        <span aria-hidden="true" className={`${PAGE_LINK_CLASS} ${PAGE_DISABLED_CLASS}`}>&laquo;</span>
                      )}

                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                        <Link
                          key={p}
                          to={{ search: pageSearch(p) }}
                          aria-current={p === page ? 'page' : undefined}
                          className={`${PAGE_LINK_CLASS} ${p === page ? PAGE_ACTIVE_CLASS : PAGE_IDLE_CLASS}`}
                        >
                          {p}
                        </Link>
                      ))}

                      {page < totalPages ? (
                        <Link to={{ search: pageSearch(page + 1) }} rel="next" aria-label="Trang sau" className={`${PAGE_LINK_CLASS} ${PAGE_IDLE_CLASS}`}>
                          &raquo;
                        </Link>
                      ) : (
                        <span aria-hidden="true" className={`${PAGE_LINK_CLASS} ${PAGE_DISABLED_CLASS}`}>&raquo;</span>
                      )}
                    </nav>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
