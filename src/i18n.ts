
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Read the saved language safely.
const savedLanguage =
  typeof window !== 'undefined'
    ? localStorage.getItem('novella_language')
    : null;

const initialLanguage =
  savedLanguage?.toLowerCase().startsWith('ar') ? 'ar' : 'en';

const resources = {
  en: {
    translation: {
      nav: {
        home: 'Home',
        men: 'Men',
        forHer: 'For Her',
        unisex: 'All Season & Unisex',
        wishlist: 'Wishlist',
        account: 'My Account',
        shoppingBag: 'Shopping Bag',
        summer: 'Summer Collection',
        winter: 'Winter Collection',
        menCollection: 'THE MEN COLLECTION',
        bold: 'Bold & Timeless.',
        language: 'العربية',
      },

      footer: {
        description:
          'Discover the art of exceptional fragrance. Timeless scents crafted with elegance, passion, and attention to every detail.',
        here: 'WE ARE HERE FOR YOU',
        contact: 'Get In Touch',
        connected: 'STAY CONNECTED',
        follow: 'Follow Us',
        rights: 'All rights reserved.',
        brandLine: 'The Art of Fragrance',
      },

      home: {
        heroAlt: 'NOVELLA Signature Perfume Flacon',
        heroKicker: 'NOVELLA PERFUMES',
        heroHeading: 'THE ART OF QUIET LUXURY',
        heroDescription:
          'Timeless fragrances crafted with intention, designed to be felt, never announced.',
        heroCta: 'DISCOVER THE COLLECTION',
        world: 'THE WORLD OF NOVELLA',
        signature: 'Signature',
        collections: 'Collections.',
        collectionDescription:
          'Explore a world of distinctive fragrances, thoughtfully selected to express every mood, every season, and every identity.',
        mensSummer: "Men's Summer",
        mensWinter: "Men's Winter",
        forHer: 'For Her',
        unisex: 'All Season & Unisex',
        explore: 'EXPLORE THE COLLECTION',
        discover: 'DISCOVER MORE',
        exploreLabel: 'Explore {{collection}} collection',
        statement: 'Find the fragrance that feels like you.',
        brandLine: 'NOVELLA — THE ART OF FRAGRANCE',
        latest: 'Latest Editions',
        newArrivals: 'New Arrivals',
        viewArrivals: 'View New Arrivals',
      },

      catalog: {
        library: 'NOVELLA Fragrance Library',
        allPerfumes: 'All Perfumes',
        summer: 'Summer',
        winter: 'Winter',
        forHer: 'For Her',
        unisex: 'All Season & Unisex',
        menSummer: "Men's Summer Collection",
        menWinter: "Men's Winter Collection",
        newArrivals: 'New Arrivals',
        bestSellers: 'Best Sellers',
        searchResults: 'Search Results',
        description: 'Discover your signature fragrance.',
        showingResults: 'Showing results for "{{search}}"',
        loading: 'Loading...',
        fragrancesCount: '{{count}} fragrances',
        sortBy: 'Sort By',
        popularity: 'Popularity',
        newest: 'Newest',
        priceLowToHigh: 'Price: Low to High',
        priceHighToLow: 'Price: High to Low',
        noFragrances: 'No fragrances found',
        emptyDescription: 'Explore another NOVELLA collection.',
        viewAll: 'View All Perfumes',
      },

      productCard: {
        gender: {
          men: 'Men',
          women: 'Women',
          unisex: 'Unisex',
        },
        season: {
          summer: 'Summer',
          winter: 'Winter',
          allSeason: 'All Season',
        },
        outOfStock: 'Out of Stock',
        newArrival: 'New Arrival',
        bestSeller: 'Best Seller',
        sizeDescription: '{{size}} ml Eau de Parfum',
        soldOut: 'Sold Out',
        addToBag: 'Add to Bag',
        addWishlist: 'Add {{name}} to Wishlist',
        removeWishlist: 'Remove {{name}} from Wishlist',
      },

      productDetail: {
        notFound: 'Fragrance Not Found',
        unavailable:
          'This creation is unavailable or has been archived from the current season.',
        returnToCatalog: 'Return to Catalog',
        backToPerfumes: 'Back to All Perfumes',
        viewImage: 'View image {{current}} of {{total}} for {{name}}',
        defaultDescription:
          'Discover the signature fragrance of NOVELLA.',
        olfactoryArchitecture: 'Olfactory Architecture',
        topNotes: 'Top Notes',
        heartNotes: 'Heart Notes',
        baseNotes: 'Base Notes',
        defaultTopNotes: 'Calabrian Bergamot',
        defaultHeartNotes: 'Botanical Accord',
        defaultBaseNotes: 'Warm Amber & Woods',
        selectVolume: 'Select Flacon Volume',
        bottlesAvailable: '{{count}} bottles available',
        outOfStock: 'Out of Stock',
        standardSize: 'Standard bottle size',
        decreaseQuantity: 'Decrease quantity',
        increaseQuantity: 'Increase quantity',
        addToBag: 'Add to Bag',
        addWishlist: 'Add to Wishlist',
        removeWishlist: 'Remove from Wishlist',
        freeShipping: 'Complimentary shipping over {{amount}} EGP',
        authenticity: 'Authentic Grasse Extrait formulation',
        gender: {
          men: 'Men',
          women: 'Women',
          unisex: 'Unisex',
        },
        season: {
          summer: 'Summer',
          winter: 'Winter',
          allSeason: 'All Season',
        },
      },

      cart: {
        selection: 'Your Selection',
        title: 'Shopping Bag',
        item: 'item',
        items: 'items',
        empty: 'Your bag is empty',
        emptyDescription:
          'Explore our Eau de Parfum and Extrait collections to select your next signature scent.',
        explore: 'Explore Perfumes',
        each: 'each',
        bottlesInStock: 'bottles in stock',
        decreaseQuantity: 'Decrease quantity',
        increaseQuantity: 'Increase quantity',
        removeItem: 'Remove',
        orderSummary: 'Order Summary',
        privilegeCode: 'Privilege Code',
        off: 'off',
        remove: 'Remove',
        apply: 'Apply',
        subtotal: 'Subtotal',
        discount: 'Discount',
        delivery: 'Delivery',
        complimentary: 'Complimentary',
        free: 'Free',
        total: 'Total',
        checkout: 'Proceed to Checkout',
        perItem: 'per item',
        availableBottle: 'bottles available',
      },
    },
  },

  ar: {
    translation: {
      nav: {
        home: 'الرئيسية',
        men: 'للرجال',
        forHer: 'للنساء',
        unisex: 'لكل المواسم والجنسين',
        wishlist: 'المفضلة',
        account: 'حسابي',
        shoppingBag: 'حقيبة التسوق',
        summer: 'مجموعة الصيف',
        winter: 'مجموعة الشتاء',
        menCollection: 'مجموعة الرجال',
        bold: 'أناقة تدوم ولا تُنسى.',
        language: 'English',
      },

      footer: {
        description:
          'اكتشف فن العطور الاستثنائية. روائح خالدة صُنعت بأناقة وشغف واهتمام بأدق التفاصيل.',
        here: 'نحن هنا من أجلك',
        contact: 'تواصل معنا',
        connected: 'ابقَ على تواصل',
        follow: 'تابعنا',
        rights: 'جميع الحقوق محفوظة.',
        brandLine: 'فن العطور',
      },

      home: {
        heroAlt: 'زجاجة عطر نوفيلّا المميزة',
        heroKicker: 'عطور نوفيلّا',
        heroHeading: 'فن الفخامة الهادئة',
        heroDescription:
          'عطور خالدة صُممت بعناية لتُشعَر بها، لا لتُعلن عن نفسها.',
        heroCta: 'اكتشف المجموعة',
        world: 'عالم نوفيلّا',
        signature: 'مجموعات',
        collections: 'نوفيلّا المميزة',
        collectionDescription:
          'اكتشف عالمًا من العطور الفريدة، المختارة بعناية لتعبّر عن كل إحساس وكل موسم وكل شخصية.',
        mensSummer: 'مجموعة الصيف للرجال',
        mensWinter: 'مجموعة الشتاء للرجال',
        forHer: 'مجموعة النساء',
        unisex: 'لكل المواسم والجنسين',
        explore: 'اكتشف المجموعة',
        discover: 'اكتشف المزيد',
        exploreLabel: 'اكتشف مجموعة {{collection}}',
        statement: 'اعثر على العطر الذي يشبهك.',
        brandLine: 'نوفيلّا — فن العطور',
        latest: 'أحدث الإصدارات',
        newArrivals: 'وصل حديثًا',
        viewArrivals: 'اكتشف أحدث العطور',
      },

      catalog: {
        library: 'مكتبة عطور نوفيلّا',
        allPerfumes: 'كل العطور',
        summer: 'الصيف',
        winter: 'الشتاء',
        forHer: 'للنساء',
        unisex: 'لكل المواسم والجنسين',
        menSummer: 'مجموعة الرجال الصيفية',
        menWinter: 'مجموعة الرجال الشتوية',
        newArrivals: 'أحدث العطور',
        bestSellers: 'الأكثر مبيعًا',
        searchResults: 'نتائج البحث',
        description: 'اكتشف عطرك المميز.',
        showingResults: 'نتائج البحث عن "{{search}}"',
        loading: 'جاري التحميل...',
        fragrancesCount: '{{count}} عطر',
        sortBy: 'ترتيب حسب',
        popularity: 'الأكثر شهرة',
        newest: 'الأحدث',
        priceLowToHigh: 'السعر: من الأقل للأعلى',
        priceHighToLow: 'السعر: من الأعلى للأقل',
        noFragrances: 'مفيش عطور موجودة',
        emptyDescription: 'اكتشف مجموعة تانية من نوفيلّا.',
        viewAll: 'عرض كل العطور',
      },

      productCard: {
        gender: {
          men: 'رجالي',
          women: 'نسائي',
          unisex: 'للجنسين',
        },
        season: {
          summer: 'صيفي',
          winter: 'شتوي',
          allSeason: 'لجميع المواسم',
        },
        outOfStock: 'غير متوفر',
        newArrival: 'وصل حديثًا',
        bestSeller: 'الأكثر مبيعًا',
        sizeDescription: '{{size}} مللي أو دو بارفان',
        soldOut: 'نفد المخزون',
        addToBag: 'أضف إلى حقيبتك',
        addWishlist: 'أضف {{name}} إلى المفضلة',
        removeWishlist: 'إزالة {{name}} من المفضلة',
      },

      productDetail: {
        notFound: 'العطر غير موجود',
        unavailable:
          'هذا العطر غير متاح حاليًا أو تم نقله إلى الأرشيف.',
        returnToCatalog: 'العودة إلى مجموعة العطور',
        backToPerfumes: 'العودة إلى كل العطور',
        viewImage: 'عرض الصورة {{current}} من {{total}} لعطر {{name}}',
        defaultDescription: 'اكتشف العطر المميز من NOVELLA.',
        olfactoryArchitecture: 'تكوين العطر',
        topNotes: 'مقدمة العطر',
        heartNotes: 'قلب العطر',
        baseNotes: 'قاعدة العطر',
        defaultTopNotes: 'برغموت كالابريا',
        defaultHeartNotes: 'مزيج من النفحات النباتية',
        defaultBaseNotes: 'العنبر الدافئ والأخشاب',
        selectVolume: 'اختر حجم الزجاجة',
        bottlesAvailable: 'متوفر {{count}} زجاجة',
        outOfStock: 'غير متوفر',
        standardSize: 'الحجم القياسي للزجاجة',
        decreaseQuantity: 'تقليل الكمية',
        increaseQuantity: 'زيادة الكمية',
        addToBag: 'أضف إلى حقيبتك',
        addWishlist: 'أضف إلى المفضلة',
        removeWishlist: 'إزالة من المفضلة',
        freeShipping: 'شحن مجاني للطلبات فوق {{amount}} EGP',
        authenticity: 'تركيبة عطرية أصلية من جراس',
        gender: {
          men: 'رجالي',
          women: 'نسائي',
          unisex: 'للجنسين',
        },
        season: {
          summer: 'صيفي',
          winter: 'شتوي',
          allSeason: 'لجميع المواسم',
        },
      },

      cart: {
        selection: 'اختياراتك',
        title: 'حقيبة التسوق',
        item: 'منتج',
        items: 'منتجات',
        empty: 'حقيبتك فارغة',
        emptyDescription:
          'اكتشف مجموعات أو دو بارفان وإكستريت واختار عطرك المميز القادم.',
        explore: 'اكتشف العطور',
        each: 'للقطعة',
        bottlesInStock: 'زجاجة متوفرة',
        decreaseQuantity: 'تقليل الكمية',
        increaseQuantity: 'زيادة الكمية',
        removeItem: 'إزالة',
        orderSummary: 'ملخص الطلب',
        privilegeCode: 'كود الخصم',
        off: 'خصم',
        remove: 'إزالة',
        apply: 'تطبيق',
        subtotal: 'المجموع الفرعي',
        discount: 'الخصم',
        delivery: 'التوصيل',
        complimentary: 'مجاني',
        free: 'مجاني',
        total: 'الإجمالي',
        checkout: 'إتمام الشراء',
        perItem: 'للقطعة',
        availableBottle: 'زجاجة متوفرة',
      },
    },
  },
};

// Initialize i18next only once.
if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources,
    lng: initialLanguage,
    fallbackLng: 'en',
    supportedLngs: ['en', 'ar'],
    load: 'languageOnly',
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
    react: {
      useSuspense: false,
    },
  });
}

// Keep the selected language saved.
i18n.on('languageChanged', (language) => {
  const normalizedLanguage = language.startsWith('ar') ? 'ar' : 'en';

  if (typeof window !== 'undefined') {
    localStorage.setItem('novella_language', normalizedLanguage);
  }
});

export default i18n;
