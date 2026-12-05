import type { MainCategory, Province } from '../types';

export const MAIN_CATEGORIES: MainCategory[] = [
  'Food',
  'Clothes',
  'Places',
  'Folk Stories',
  'Crafts',
  'Remedies',
  'Farming',
];

export const CATEGORY_SUBCATEGORIES: Record<MainCategory, string[]> = {
  Food: ['Main dishes', 'Breads', 'Sweets', 'Drinks', 'Pickles and preserves'],
  Clothes: ['Embroidery', 'Traditional wear', 'Shawls and textiles', 'Jewellery'],
  Places: ['Forts and palaces', 'Mosques and shrines', 'Archaeological sites', 'Gardens'],
  'Folk Stories': ['Legends', 'Folk songs', 'Proverbs', 'Lullabies'],
  Crafts: ['Pottery', 'Woodwork', 'Truck art', 'Weaving'],
  Remedies: ['Herbal', 'Home remedies', 'Dietary'],
  Farming: ['Crops', 'Irrigation', 'Seasonal practices', 'Livestock'],
};

export const PROVINCES: Province[] = [
  'Punjab',
  'Sindh',
  'Balochistan',
  'Khyber Pakhtunkhwa',
  'Gilgit-Baltistan',
  'Azad Kashmir',
  'Islamabad',
];

export const PROVINCE_VIEWPORTS: Record<
  'All' | Province,
  { lat: number; lng: number; zoom: number }
> = {
  All: { lat: 30.3753, lng: 69.3451, zoom: 5 },
  Punjab: { lat: 31.1704, lng: 72.7097, zoom: 7 },
  Sindh: { lat: 25.8943, lng: 68.5247, zoom: 7 },
  Balochistan: { lat: 28.4907, lng: 65.0958, zoom: 6 },
  'Khyber Pakhtunkhwa': { lat: 34.7, lng: 72.2, zoom: 7 },
  'Gilgit-Baltistan': { lat: 35.88, lng: 74.98, zoom: 7 },
  'Azad Kashmir': { lat: 33.9259, lng: 73.781, zoom: 8 },
  Islamabad: { lat: 33.6844, lng: 73.0479, zoom: 11 },
  Pakistan: { lat: 30.3753, lng: 69.3451, zoom: 5 },
};

export function inferProvinceFromRegion(region: string, rawProvince?: string): Province {
  const combined = `${rawProvince ?? ''} ${region ?? ''}`.toLowerCase();
  if (combined.includes('sindh') || combined.includes('karachi') || combined.includes('hyderabad') || combined.includes('bhitshah') || combined.includes('matiari') || combined.includes('thatta') || combined.includes('larkana') || combined.includes('tharparkar') || combined.includes('mohenjo')) {
    return 'Sindh';
  }
  if (combined.includes('balochistan') || combined.includes('quetta') || combined.includes('mastung') || combined.includes('pishin') || combined.includes('turbat') || combined.includes('kalat') || combined.includes('zhob') || combined.includes('makran')) {
    return 'Balochistan';
  }
  if (combined.includes('khyber') || combined.includes('kpk') || combined.includes('peshawar') || combined.includes('swat') || combined.includes('chitral') || combined.includes('kaghan') || combined.includes('hazara') || combined.includes('mardan') || combined.includes('abbottabad')) {
    return 'Khyber Pakhtunkhwa';
  }
  if (combined.includes('gilgit') || combined.includes('baltistan') || combined.includes('hunza') || combined.includes('skardu') || combined.includes('karimabad') || combined.includes('nagar')) {
    return 'Gilgit-Baltistan';
  }
  if (combined.includes('kashmir') || combined.includes('muzaffarabad') || combined.includes('neelum') || combined.includes('mirpur')) {
    return 'Azad Kashmir';
  }
  if (combined.includes('islamabad')) {
    return 'Islamabad';
  }
  if (combined.includes('punjab') || combined.includes('lahore') || combined.includes('multan') || combined.includes('gujranwala') || combined.includes('rawalpindi') || combined.includes('taxila') || combined.includes('jhelum') || combined.includes('bahawalpur') || combined.includes('sialkot') || combined.includes('rohtas')) {
    return 'Punjab';
  }
  return 'Pakistan';
}

export function migrateLegacyCategory(
  rawMainCategory: string | undefined,
  rawCategory: string | undefined,
  title = '',
  summary = '',
  subCategoryInput = '',
): { mainCategory: MainCategory; subCategory: string } {
  const normalizedMain = (rawMainCategory || '').trim();
  if ((MAIN_CATEGORIES as string[]).includes(normalizedMain)) {
    const mc = normalizedMain as MainCategory;
    const subs = CATEGORY_SUBCATEGORIES[mc];
    const cleanSub = subs.includes(subCategoryInput)
      ? subCategoryInput
      : subCategoryInput.trim() || subs[0];
    return { mainCategory: mc, subCategory: cleanSub };
  }

  const oldCat = (rawCategory || '').trim().toLowerCase();
  const text = `${title} ${summary}`.toLowerCase();

  if (oldCat === 'recipe' || oldCat === 'recipes' || oldCat === 'food') {
    if (/kahwa|tea|lassi|drink|sharbat|chai/.test(text)) {
      return { mainCategory: 'Food', subCategory: 'Drinks' };
    }
    if (/roti|naan|paratha|bread|kulcha/.test(text)) {
      return { mainCategory: 'Food', subCategory: 'Breads' };
    }
    if (/halwa|kheer|sweet|mithai|barfi|jalebi/.test(text)) {
      return { mainCategory: 'Food', subCategory: 'Sweets' };
    }
    if (/achaar|pickle|murabba|chutney|preserve/.test(text)) {
      return { mainCategory: 'Food', subCategory: 'Pickles and preserves' };
    }
    return { mainCategory: 'Food', subCategory: 'Main dishes' };
  }

  if (oldCat === 'remedy' || oldCat === 'remedies') {
    if (/diet|food|eat|khichdi|soup/.test(text)) {
      return { mainCategory: 'Remedies', subCategory: 'Dietary' };
    }
    if (/herb|ajwain|saunf|kahwa|tulsi|neem/.test(text)) {
      return { mainCategory: 'Remedies', subCategory: 'Herbal' };
    }
    return { mainCategory: 'Remedies', subCategory: 'Home remedies' };
  }

  if (oldCat === 'craft' || oldCat === 'crafts') {
    if (/embroid|doch|phulkari|rilli|shawl|ajrak|textile|dress/.test(text)) {
      if (/embroid|doch|phulkari/.test(text)) {
        return { mainCategory: 'Clothes', subCategory: 'Embroidery' };
      }
      if (/ajrak|shawl/.test(text)) {
        return { mainCategory: 'Clothes', subCategory: 'Shawls and textiles' };
      }
    }
    if (/potter|kashigar|clay|ceramic|tile/.test(text)) {
      return { mainCategory: 'Crafts', subCategory: 'Pottery' };
    }
    if (/wood|carv/.test(text)) {
      return { mainCategory: 'Crafts', subCategory: 'Woodwork' };
    }
    if (/truck/.test(text)) {
      return { mainCategory: 'Crafts', subCategory: 'Truck art' };
    }
    return { mainCategory: 'Crafts', subCategory: 'Weaving' };
  }

  if (oldCat === 'farming method' || oldCat === 'farming methods' || oldCat === 'farming') {
    if (/karez|irrigat|canal|water|well/.test(text)) {
      return { mainCategory: 'Farming', subCategory: 'Irrigation' };
    }
    if (/crop|wheat|rice|apricot|harvest/.test(text)) {
      return { mainCategory: 'Farming', subCategory: 'Crops' };
    }
    if (/livestock|goat|camel|cattle/.test(text)) {
      return { mainCategory: 'Farming', subCategory: 'Livestock' };
    }
    return { mainCategory: 'Farming', subCategory: 'Seasonal practices' };
  }

  if (oldCat === 'places' || oldCat === 'place') {
    return { mainCategory: 'Places', subCategory: 'Forts and palaces' };
  }

  if (oldCat === 'clothes' || oldCat === 'clothing') {
    return { mainCategory: 'Clothes', subCategory: 'Traditional wear' };
  }

  // Folk Story / default
  if (/song|geet|tappa|dhola/.test(text)) {
    return { mainCategory: 'Folk Stories', subCategory: 'Folk songs' };
  }
  if (/proverb|kahawat|muhavra/.test(text)) {
    return { mainCategory: 'Folk Stories', subCategory: 'Proverbs' };
  }
  if (/lori|lullab/.test(text)) {
    return { mainCategory: 'Folk Stories', subCategory: 'Lullabies' };
  }
  return { mainCategory: 'Folk Stories', subCategory: 'Legends' };
}
