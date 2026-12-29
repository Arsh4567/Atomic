export const CURRENCIES = ['$', '€', '£', '₹', 'Rs', '৳', '₦', 'R$', 'R', '¥', '₩', '₱', 'RM', 'Rp', '₺', 'zł', 'kr', 'CHF'];

const BY_REGION: Record<string, string> = {
  IN: '₹', PK: 'Rs', LK: 'Rs', NP: 'Rs', BD: '৳', NG: '₦', BR: 'R$', ZA: 'R', JP: '¥', CN: '¥', KR: '₩', PH: '₱',
  MY: 'RM', ID: 'Rp', TR: '₺', PL: 'zł', SE: 'kr', NO: 'kr', DK: 'kr', CH: 'CHF', GB: '£',
  DE: '€', FR: '€', ES: '€', IT: '€', NL: '€', BE: '€', AT: '€', IE: '€', PT: '€', FI: '€', GR: '€',
};

export function guessCurrency(locale: string = typeof navigator === 'undefined' ? 'en-US' : navigator.language): string {
  const region = locale.split('-').pop()?.toUpperCase() ?? '';
  return BY_REGION[region] ?? '$';
}
