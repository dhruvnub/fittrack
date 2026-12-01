// Common names only where the reference recipe identifies the same dish.
const aliases = {
  ASC096: ['roti', 'rotis', 'chapati', 'chapatti', 'phulka', 'plain roti', 'plain chapati',
    'roti (whole wheat flatbread)', 'रोटी', 'चपाती'],
  ASC097: ['plain paratha', 'सादा पराठा'],
  ASC098: ['aloo paratha', 'आलू पराठा', 'आलू का पराठा', 'potato stuffed paratha',
    'aloo paratha (potato stuffed flatbread)', 'stuffed aloo paratha'],
  ASC099: ['mooli paratha', 'मूली पराठा', 'radish stuffed paratha'],
  ASC100: ['gobi paratha', 'gobhi paratha', 'phool gobhi paratha', 'गोभी पराठा', 'cauliflower stuffed paratha'],
  ASC103: ['matar paratha', 'मटर पराठा'],
  ASC105: ['पनीर पराठा', 'paneer stuffed paratha'],
  ASC107: ['plain puri', 'पूरी'],
  ASC115: ['veg pulao', 'vegetable pulao'],
  ASC122: ['mutton biriyani'],
  ASC123: ['veg biryani', 'veg biriyani', 'vegetable biriyani'],
  ASC142: ['plain naan', 'नान'],
  ASC144: ['idly', 'idlis', 'plain idli', 'idli (steamed rice cakes)', 'इडली', 'இட்லி'],
  ASC146: ['मसाला डोसा', 'masala dosai'],
  ASC147: ['rava dosa', 'suji dosa', 'sooji dosa'],
  ASC148: ['onion tomato uttapam', 'tomato onion uttapam'],
  ASC161: ['kala chana curry', 'kala channa curry'],
  ASC162: ['chole', 'chhole', 'chana masala', 'kabuli chana curry', 'छोले', 'चना मसाला'],
  ASC165: ['rajma', 'rajmah', 'rajma curry', 'राजमा'],
  ASC167: ['sambhar', 'saambar', 'सांभर', 'सांबार', 'சாம்பார்'],
  ASC191: ['mutter paneer', 'mattar paneer', 'मटर पनीर'],
  ASC215: ['पालक पनीर'],
  ASC217: ['sarson ka sag', 'सरसों का साग'],
  ASC240: ['murgh curry', 'चिकन करी'],
  ASC242: ['murgh makhani', 'बटर चिकन'],
  ASC279: ['dahi vada', 'dahi bhalla', 'दही भल्ला'],
  ASC361: ['aloo samosa', 'आलू समोसा', 'potato filled samosa'],
  ASC381: ['paneer tikka', 'पनीर टिक्का'],
  ASC386: ['coconut chutney', 'nariyal chutney', 'नारियल चटनी'],
  BFP039: ['upma', 'rava upma', 'suji upma', 'sooji upma', 'उपमा'],
  BFP044: ['pohe', 'पोहा', 'पोहे'],
  BFP110: ['fenugreek paratha', 'मेथी पराठा'],
  BFP134: ['jeera rice', 'jeera pulao', 'zeera pulao', 'जीरा राइस'],
  BFP136: ['peas pulao', 'matar pulao', 'मटर पुलाव'],
  BFP144: ['khichdi', 'khichri', 'khichadi', 'खिचड़ी'],
  BFP148: ['plain dosai', 'plain rice dosa', 'dosa', 'dosai', 'डोसा', 'தோசை'],
  BFP152: ['plain uttapam', 'उत्तपम', 'ஊத்தப்பம்'],
  BFP153: ['plain appam', 'അപ്പം'],
  BFP436: ['medu wada', 'मेदू वड़ा', 'உளுந்து வடை'],
  BFP439: ['khaman dhokla', 'khaman'],
  OSR104: ['methi thepla', 'मेथी थेपला', 'મેથી થેપલા'],
  OSR105: ['puttu', 'ari puttu', 'പുട്ട്'],
  OSR112: ['पाव भाजी', 'pao bhaji'],
  OSR139: ['दाल मखनी'],
  OSR142: ['chana dal', 'चना दाल'],
};

const spellings = new Map(Object.entries({
  aaloo: 'aloo', alu: 'aloo', parantha: 'paratha', paranthas: 'paratha', parathas: 'paratha',
  biriyani: 'biryani', pulav: 'pulao', pilau: 'pulao', daal: 'dal', dhal: 'dal',
  channa: 'chana', chhole: 'chole', dosai: 'dosa', idly: 'idli', idlis: 'idli',
  khichadi: 'khichdi', khichri: 'khichdi', khitchdi: 'khichdi', sabudhana: 'sabudana',
  sambhar: 'sambar', saambar: 'sambar', sooji: 'suji', uttappam: 'uttapam', uthappam: 'uttapam',
  mattar: 'matar', mutter: 'matar', rajmah: 'rajma', puri: 'poori', pyaz: 'pyaaz',
  bhajiya: 'bhajia', pakoda: 'pakora', pakode: 'pakora', pakoras: 'pakora',
}));

function usableRecipe({ name, nutrients }) {
  // Some INDB fried recipes appear to count the oil in the pan as part of the serving.
  // Withhold these outliers rather than making an assumption about absorbed oil.
  return nutrients.fat < 60 && !(nutrients.fat >= 50 && /\b(?:poori|samosa|pakora|pakoda|vada|bhatura)\b/i.test(name));
}

function foodKey(name) {
  return name.normalize('NFKC').toLowerCase()
    .replace(/^(?:\d+(?:\.\d+)?\s*(?:grams?|g|pieces?|bowls?|servings?|cups?)\s*(?:of\s+)?)/, '')
    .replace(/\s+\d+(?:\.\d+)?\s*(?:grams?|g|pieces?|bowls?|servings?|cups?)\s*$/, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

function recipeKey(name) {
  // Keep both sides of slashes unless they are alternate spellings of the same word.
  const words = name.toLowerCase().replace(/([a-z]+)\s*\/\s*([a-z]+)/g, (part, left, right) =>
    (spellings.get(left) ?? left) === (spellings.get(right) ?? right) ? left : part);
  return foodKey(words).split(' ').map(word => spellings.get(word) ?? word)
    .filter(word => !['ka', 'ki', 'ke'].includes(word)).join(' ');
}

function recipeNames({ id, name }) {
  const scopedAliases = name.match(/\(([^()]+)\)/g) ?? [];
  const main = name.replace(/\([^()]*\)/g, '').trim();
  const names = [main, ...scopedAliases.map(part => part.slice(1, -1))];
  // A one-word fragment in "Suji/Rava dosa" can name a raw ingredient.
  const alternatives = names.flatMap(part => part.split(/[,/]/).filter(alias => foodKey(alias).includes(' ')));
  return [name, ...names, ...alternatives, ...(aliases[id] ?? [])];
}

export function createIndianFoodSearch(recipes = []) {
  const byName = new Map();
  const officialNames = new Map();
  const normalizedTitles = new Map();
  const index = (map, key, record) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(record);
  };
  const searchable = recipes.map(row => {
    const record = { ...row, source: 'indian-recipe' };
    const keys = [...new Set(recipeNames(row).map(recipeKey).filter(Boolean))];
    index(officialNames, foodKey(row.name), record);
    index(normalizedTitles, recipeKey(row.name), record);
    for (const key of keys) index(byName, key, record);
    return { record, keys };
  });
  function exact(name) {
    const key = recipeKey(name);
    const match = officialNames.get(foodKey(name)) ?? normalizedTitles.get(key) ?? byName.get(key);
    if (match) return match.length === 1 && usableRecipe(match[0]) ? match[0] : undefined;
    // Only remove a bare leading count when the whole remainder is an exact recipe name.
    const withoutCount = name.replace(/^\s*\d+\s+/, '');
    if (withoutCount !== name) return exact(withoutCount);
    return undefined;
  }

  return {
    available: searchable.length > 0,
    exact,
    search(query) {
      const key = recipeKey(query);
      if (!key) return [];
      const best = exact(query);
      const direct = [...new Set([best, ...(byName.get(key) ?? [])].filter(row => row && usableRecipe(row)))];
      const words = key.split(' ');
      const similar = searchable.filter(({ record, keys }) => usableRecipe(record) && !direct.includes(record) &&
        keys.some(value => words.every(word => value.split(' ').includes(word))));
      return [...direct, ...similar.map(({ record }) => record)].slice(0, 12);
    },
  };
}
