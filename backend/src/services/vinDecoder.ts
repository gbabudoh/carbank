import crypto from 'crypto';

const WMI_MAP: Record<string, string> = {
  '1G1': 'Chevrolet', '1HG': 'Honda', '1FA': 'Ford', '1FT': 'Ford',
  '2HG': 'Honda', '3FA': 'Ford', '5YJ': 'Tesla', 'JHM': 'Honda',
  'JTD': 'Toyota', 'JTE': 'Toyota', 'WBA': 'BMW', 'WBS': 'BMW',
  'WDB': 'Mercedes-Benz', 'WDD': 'Mercedes-Benz', 'WAU': 'Audi',
  'YV1': 'Volvo', 'ZFF': 'Ferrari', 'AAV': 'Volkswagen',
};

const YEAR_CODES: Record<string, number> = {
  A: 2010, B: 2011, C: 2012, D: 2013, E: 2014, F: 2015,
  G: 2016, H: 2017, J: 2018, K: 2019, L: 2020, M: 2021,
  N: 2022, P: 2023, R: 2024, S: 2025, T: 2026, V: 2027,
};

export function hashVin(vin: string): string {
  return crypto.createHash('sha256').update(vin.toUpperCase()).digest('hex');
}

export function validateVin(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/i.test(vin);
}

export function decodeVin(vin: string): { make?: string; year?: number } {
  const upper = vin.toUpperCase();
  const wmi = upper.slice(0, 3);
  const yearChar = upper[9];

  return {
    make: WMI_MAP[wmi],
    year: YEAR_CODES[yearChar],
  };
}
