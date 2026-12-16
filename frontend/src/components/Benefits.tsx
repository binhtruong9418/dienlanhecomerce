import { ShieldCheck, Wrench, Headphones } from 'lucide-react';

export function Benefits() {
  const benefits = [
    {
      icon: ShieldCheck,
      title: 'Hàng chính hãng',
      description: 'Sản phẩm và linh kiện có nguồn gốc rõ ràng, được kiểm tra kỹ trước khi giao đến khách hàng.',
      color: 'bg-blue-500',
    },
    {
      icon: Wrench,
      title: 'Bảo hành rõ ràng',
      description: 'Chính sách bảo hành, đổi trả minh bạch. Hỗ trợ kỹ thuật và xử lý sự cố nhanh chóng.',
      color: 'bg-green-500',
    },
    {
      icon: Headphones,
      title: 'Tư vấn tận tình',
      description: 'Tư vấn đúng nhu cầu, báo giá nhanh qua hotline và Zalo, đồng hành cả sau khi mua hàng.',
      color: 'bg-yellow-500',
    },
  ];

  return (
    <section className="py-16 bg-white">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="mb-4">Lợi ích vượt trội</h2>
          <p className="text-secondary-600 max-w-2xl mx-auto">
            Những ưu điểm nổi bật khi sử dụng sản phẩm của chúng tôi
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {benefits.map((benefit, index) => {
            const Icon = benefit.icon;
            return (
              <div
                key={index}
                className="text-center p-8 rounded-2xl bg-secondary-50 hover:bg-white hover:shadow-xl transition-all group border-2 border-transparent hover:border-primary-500"
              >
                <div className={`${benefit.color} w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform shadow-lg`}>
                  <Icon className="w-10 h-10 text-white" />
                </div>
                <h3 className="mb-3">{benefit.title}</h3>
                <p className="text-secondary-600 leading-relaxed">
                  {benefit.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
