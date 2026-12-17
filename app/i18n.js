// To add a language, add its translations here
const translations = {
  de: {
    description: 'Beschreibung',
    error: 'Es ist ein Fehler aufgetreten:',
    graph: 'Diagramm',
    history: 'Verlauf',
    loading: 'wird geladen…',
    moreInformation: 'Mehr Informationen',
    noData: 'Keine Daten verfügbar',
    noDescription: 'Keine Beschreibung verfügbar.',
    noMeasurements: 'Leider gibt es hierfür keine aktuellen Messwerte.',
    notFound: 'Nicht gefunden',
    notFoundDetails: 'Diese senseBox gibt es nicht (mehr).',
    sensor: 'Sensor',
    sensors: 'Sensoren'
  },
  en: {
    description: 'Description',
    error: 'An error occurred:',
    graph: 'Graph',
    history: 'History',
    loading: 'Loading…',
    moreInformation: 'More information',
    noData: 'No data available',
    noDescription: 'No description available.',
    noMeasurements: 'There are no recent measurements for this sensor.',
    notFound: 'Not found',
    notFoundDetails: 'This senseBox does not exist (anymore).',
    sensor: 'Sensor',
    sensors: 'Sensors'
  }
};

const getLanguage = function getLanguage(locale) {
  return locale.split('-')[0].toLowerCase();
};

// The first language of the user's browser settings that is available. Keep the
// region (like in de-CH), because it affects how dates and numbers are written.
const locale =
  navigator.languages.find(tag =>
    Object.hasOwn(translations, getLanguage(tag))
  ) ?? 'en';

export const language = getLanguage(locale);

export const t = function t(key) {
  return translations[language][key];
};

// Translates elements like <a data-i18n="key"> and <a data-i18n-label="key">
export const translateElements = function translateElements(root) {
  root.lang = language;
  for (const element of root.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of root.querySelectorAll('[data-i18n-label]')) {
    element.setAttribute('aria-label', t(element.dataset.i18nLabel));
  }
};

const numberFormat = new Intl.NumberFormat(locale, {
  maximumFractionDigits: 10,
  useGrouping: false
});

export const formatNumber = function formatNumber(value) {
  const number = parseFloat(value);

  return Number.isNaN(number) ? String(value) : numberFormat.format(number);
};

const dayFormat = new Intl.DateTimeFormat(locale, {
  day: 'numeric',
  month: 'short'
});

export const formatDay = function formatDay(date) {
  return dayFormat.format(date);
};

const relativeTimeFormat = new Intl.RelativeTimeFormat(locale);
const TIME_UNITS = [
  ['year', 31536000],
  ['month', 2592000],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60]
];

export const formatTimeAgo = function formatTimeAgo(date) {
  const seconds = Math.max(0, Math.floor((Date.now() - date) / 1000));

  // Use a unit from 2 on, '75 minutes ago' says more than '1 hour ago'
  for (const [unit, length] of TIME_UNITS) {
    const interval = Math.floor(seconds / length);
    if (interval > 1) {
      return relativeTimeFormat.format(-interval, unit);
    }
  }

  return relativeTimeFormat.format(-seconds, 'second');
};
