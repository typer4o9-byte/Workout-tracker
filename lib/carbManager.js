'use strict';

function stripBom(text) {
  return String(text || '').replace(/^\uFEFF/, '');
}

function parseCsv(text) {
  const input = stripBom(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      if (row.some((value) => String(value).trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((value) => String(value).trim() !== '')) rows.push(row);
  return rows;
}

function normalizeHeader(header) {
  return String(header || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[%]/g, ' ')
    .replace(/[_/]+/g, ' ')
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findHeaderRow(rows) {
  const maxScan = Math.min(rows.length, 12);
  for (let i = 0; i < maxScan; i += 1) {
    const normalized = rows[i].map(normalizeHeader);
    const hasDate = normalized.some((header) => isDateHeader(header));
    const hasMetric = normalized.some(
      (header) =>
        isCaloriesHeader(header) ||
        isProteinHeader(header) ||
        isFatHeader(header) ||
        isNetCarbsHeader(header) ||
        isCarbsHeader(header) ||
        isWeightHeader(header)
    );
    if (hasDate && hasMetric) return i;
  }
  return rows.length ? 0 : -1;
}

function isDateHeader(header) {
  return (
    header === 'date' ||
    header === 'day' ||
    header === 'log date' ||
    header === 'logged date' ||
    header === 'logged on' ||
    header === 'entry date' ||
    header === 'measurement date'
  );
}

function isCaloriesHeader(header) {
  if (header.includes('goal') || header.includes('burn') || header.includes('remaining')) return false;
  return (
    header === 'calories' ||
    header === 'calorie' ||
    header === 'cals' ||
    header === 'kcal' ||
    header === 'energy' ||
    header === 'energy kcal' ||
    header === 'calories kcal' ||
    header === 'kilojoules' ||
    header === 'kj' ||
    header === 'energy kj' ||
    header.startsWith('calories ') ||
    header.startsWith('energy ')
  );
}

function isProteinHeader(header) {
  if (header.includes('goal')) return false;
  return header === 'protein' || header.startsWith('protein ');
}

function isFatHeader(header) {
  if (header.includes('goal') || header.includes('body fat')) return false;
  return (
    header === 'fat' ||
    header === 'fats' ||
    header === 'total fat' ||
    header.startsWith('fat ') ||
    header.startsWith('total fat ')
  );
}

function isNetCarbsHeader(header) {
  return (
    header === 'net carbs' ||
    header === 'net carb' ||
    header === 'netcarbs' ||
    header.startsWith('net carbs ') ||
    header.startsWith('net carb ')
  );
}

function isCarbsHeader(header) {
  if (isNetCarbsHeader(header) || header.includes('goal') || header.includes('fiber')) return false;
  return (
    header === 'carbs' ||
    header === 'carb' ||
    header === 'total carbs' ||
    header === 'total carb' ||
    header === 'carbohydrates' ||
    header === 'carbohydrate' ||
    header.startsWith('carbs ') ||
    header.startsWith('total carbs ') ||
    header.startsWith('carbohydrate')
  );
}

function isWeightHeader(header) {
  if (header.includes('body fat') || header.includes('goal')) return false;
  return (
    header === 'weight' ||
    header === 'body weight' ||
    header === 'bodyweight' ||
    header === 'scale weight' ||
    header.startsWith('weight ') ||
    header.startsWith('body weight ')
  );
}

function isFoodLevelHeader(header) {
  return (
    header === 'food' ||
    header === 'item' ||
    header === 'description' ||
    header === 'food name' ||
    header === 'meal' ||
    header === 'meal name'
  );
}

function mapHeaders(headers) {
  const mapped = {
    date: -1,
    calories: -1,
    caloriesUnit: 'kcal',
    protein: -1,
    fat: -1,
    carbs: -1,
    netCarbs: -1,
    weight: -1,
    weightUnit: 'lb',
    foodLevel: false,
  };

  headers.forEach((raw, index) => {
    const header = normalizeHeader(raw);
    if (mapped.date === -1 && isDateHeader(header)) mapped.date = index;
    if (mapped.calories === -1 && isCaloriesHeader(header)) {
      mapped.calories = index;
      mapped.caloriesUnit = header.includes('kj') || header.includes('kilojoule') ? 'kj' : 'kcal';
    }
    if (mapped.protein === -1 && isProteinHeader(header)) mapped.protein = index;
    if (mapped.fat === -1 && isFatHeader(header)) mapped.fat = index;
    if (mapped.netCarbs === -1 && isNetCarbsHeader(header)) mapped.netCarbs = index;
    if (mapped.carbs === -1 && isCarbsHeader(header)) mapped.carbs = index;
    if (mapped.weight === -1 && isWeightHeader(header)) {
      mapped.weight = index;
      mapped.weightUnit = header.includes('kg') ? 'kg' : 'lb';
    }
    if (isFoodLevelHeader(header)) mapped.foodLevel = true;
  });

  return mapped;
}

function parseNumber(value) {
  if (value === undefined || value === null) return null;
  const cleaned = String(value).trim().replace(/,/g, '');
  if (!cleaned) return null;
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const number = Number(match[0]);
  return Number.isFinite(number) ? number : null;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function parseDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;

  let match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return `${match[1]}-${pad2(match[2])}-${pad2(match[3])}`;

  match = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (match) return `${match[1]}-${pad2(match[2])}-${pad2(match[3])}`;

  match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) return `${match[3]}-${pad2(match[1])}-${pad2(match[2])}`;

  match = raw.match(/^(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (match) return `${match[3]}-${pad2(match[1])}-${pad2(match[2])}`;

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function convertWeight(value, unit) {
  if (value === null) return null;
  const lbs = unit === 'kg' ? value * 2.2046226218 : value;
  if (lbs < 50 || lbs > 700) return null;
  return round1(lbs);
}

function convertCalories(value, unit) {
  if (value === null) return null;
  const kcal = unit === 'kj' ? value / 4.184 : value;
  return Math.round(kcal);
}

function emptyNutrition(date) {
  return {
    date,
    calories: null,
    protein_g: null,
    carbs_g: null,
    net_carbs_g: null,
    fat_g: null,
  };
}

function addNullable(current, incoming) {
  if (incoming === null || incoming === undefined) return current;
  if (current === null || current === undefined) return incoming;
  return current + incoming;
}

function parseCarbManagerCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) {
    return { nutrition: [], weights: [], skipped: 0, headers: [] };
  }

  const headerIndex = findHeaderRow(rows);
  if (headerIndex < 0) {
    throw new Error('Could not find a Carb Manager header row');
  }

  const headers = rows[headerIndex];
  const mapped = mapHeaders(headers);
  if (mapped.date === -1) {
    throw new Error('CSV is missing a Date column');
  }
  if (
    mapped.calories === -1 &&
    mapped.protein === -1 &&
    mapped.fat === -1 &&
    mapped.carbs === -1 &&
    mapped.netCarbs === -1 &&
    mapped.weight === -1
  ) {
    throw new Error('CSV does not contain nutrition or weight columns');
  }

  const nutritionByDate = new Map();
  const weightsByDate = new Map();
  let skipped = 0;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    const date = parseDate(row[mapped.date]);
    if (!date) {
      skipped += 1;
      continue;
    }

    const calories = mapped.calories === -1 ? null : convertCalories(parseNumber(row[mapped.calories]), mapped.caloriesUnit);
    const protein = mapped.protein === -1 ? null : parseNumber(row[mapped.protein]);
    const fat = mapped.fat === -1 ? null : parseNumber(row[mapped.fat]);
    const carbs = mapped.carbs === -1 ? null : parseNumber(row[mapped.carbs]);
    const netCarbs = mapped.netCarbs === -1 ? null : parseNumber(row[mapped.netCarbs]);
    const weight = mapped.weight === -1 ? null : convertWeight(parseNumber(row[mapped.weight]), mapped.weightUnit);

    const hasNutrition = [calories, protein, fat, carbs, netCarbs].some((value) => value !== null);
    if (hasNutrition) {
      const current = nutritionByDate.get(date) || emptyNutrition(date);
      if (mapped.foodLevel) {
        current.calories = addNullable(current.calories, calories);
        current.protein_g = addNullable(current.protein_g, protein);
        current.fat_g = addNullable(current.fat_g, fat);
        current.carbs_g = addNullable(current.carbs_g, carbs);
        current.net_carbs_g = addNullable(current.net_carbs_g, netCarbs);
      } else {
        if (calories !== null) current.calories = calories;
        if (protein !== null) current.protein_g = protein;
        if (fat !== null) current.fat_g = fat;
        if (carbs !== null) current.carbs_g = carbs;
        if (netCarbs !== null) current.net_carbs_g = netCarbs;
      }
      nutritionByDate.set(date, current);
    }

    if (weight !== null) {
      weightsByDate.set(date, weight);
    }

    if (!hasNutrition && weight === null) skipped += 1;
  }

  const nutrition = [...nutritionByDate.values()]
    .map((entry) => ({
      date: entry.date,
      calories: entry.calories === null ? null : Math.round(entry.calories),
      protein_g: entry.protein_g === null ? null : round1(entry.protein_g),
      carbs_g: entry.carbs_g === null ? null : round1(entry.carbs_g),
      net_carbs_g: entry.net_carbs_g === null ? null : round1(entry.net_carbs_g),
      fat_g: entry.fat_g === null ? null : round1(entry.fat_g),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const weights = [...weightsByDate.entries()]
    .map(([date, weight]) => ({ date, weight }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    nutrition,
    weights,
    skipped,
    headers: headers.map((header) => String(header).trim()),
    foodLevel: mapped.foodLevel,
  };
}

module.exports = {
  parseCsv,
  parseCarbManagerCsv,
  parseDate,
  normalizeHeader,
};
