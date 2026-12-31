// UI language toggle: English / French / Malayalam for headings,
// buttons and settings labels. Weather descriptions come from the API
// in English and are shown as-is — never machine-faked here.

export const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "ml", label: "മലയാളം" },
];

const STRINGS = {
  en: {
    today: "Today", highlights: "Today's Highlights", goodDayFor: "Good day for…",
    thisWeek: "This Week", next14: "Next 14 Days", radar: "Precipitation radar",
    planAhead: "Plan ahead", settings: "Settings", theme: "Theme", windUnit: "Wind unit",
    outlook: "Outlook", density: "Density", animations: "Animations", accent: "Accent",
    language: "Language", alerts: "Rain/snow alerts", notifyMe: "Notify me",
    alertsOn: "On — tap to turn off", searchPlaceholder: "Search for places ...",
    feelsLike: "Feels like", updated: "Updated", saved: "Saved",
    refresh: "Refresh weather", share: "Share weather summary",
    shareLink: "Copy link to this view", embed: "Copy embed code",
    voice: "Read forecast aloud", stopVoice: "Stop reading",
    install: "Install app", bestWindow: "Best time to be outside",
    tomorrow: "Tomorrow", stargazing: "Stargazing tonight",
    photography: "Photography light", solarGarden: "Solar & garden",
    totals: "Rain & snow totals", compareHistory: "Compared to…",
    yesterday: "yesterday", lastYear: "this day last year",
    customAlerts: "Custom alerts (while app is open)",
    alertTempBelow: "Temp below °C", alertTempAbove: "Temp above °C",
    alertRainChance: "Rain chance above %", chartTitle: "Next 24 hours",
    play: "Play radar animation", pause: "Pause radar animation",
    forecastUnavailable: "Forecast unavailable", simple: "Simple", allFeatures: "All features", viewMode: "View mode", atmosphere: "Atmosphere, earth & space", models: "Forecast models", calculators: "Scores & calculators", explore: "Explore & plan",
    tripPlanner: "Trip planner", commute: "Commute departure", historical: "Historical explorer", from: "From", to: "To", departure: "Departure", travelTime: "Travel time", hours: "Hours", minutes: "Minutes", planTrip: "Plan trip", searchPlace: "Search place", distance: "Distance", straightLine: "straight-line", arrival: "Arrival", packing: "Packing hint", hazards: "Watch out", bestDeparture: "Flexible? Better departure", runnerUp: "Runner-up windows", pastDate: "Past date", climateMonth: "Climate month", lookUp: "Look up", summarize: "Summarize", loading: "Loading…",
  },
  fr: {
    today: "Aujourd'hui", highlights: "Points forts du jour", goodDayFor: "Bonne journée pour…",
    thisWeek: "Cette semaine", next14: "14 prochains jours", radar: "Radar de précipitations",
    planAhead: "Planifier", settings: "Réglages", theme: "Thème", windUnit: "Unité de vent",
    outlook: "Prévisions", density: "Densité", animations: "Animations", accent: "Accent",
    language: "Langue", alerts: "Alertes pluie/neige", notifyMe: "Me prévenir",
    alertsOn: "Activé — toucher pour désactiver", searchPlaceholder: "Rechercher un lieu ...",
    feelsLike: "Ressenti", updated: "Mis à jour", saved: "Enregistré",
    refresh: "Actualiser la météo", share: "Partager le résumé météo",
    shareLink: "Copier le lien vers cette vue", embed: "Copier le code d'intégration",
    voice: "Lire les prévisions à voix haute", stopVoice: "Arrêter la lecture",
    install: "Installer l'application", bestWindow: "Meilleur moment pour sortir",
    tomorrow: "Demain", stargazing: "Observation des étoiles ce soir",
    photography: "Lumière photo", solarGarden: "Solaire et jardin",
    totals: "Totaux pluie et neige", compareHistory: "Comparé à…",
    yesterday: "hier", lastYear: "ce jour l'an dernier",
    customAlerts: "Alertes personnalisées (app ouverte)",
    alertTempBelow: "Temp. sous °C", alertTempAbove: "Temp. au-dessus de °C",
    alertRainChance: "Risque de pluie au-dessus de %", chartTitle: "24 prochaines heures",
    play: "Lire l'animation radar", pause: "Pause de l'animation radar",
    forecastUnavailable: "Prévisions indisponibles", simple: "Simple", allFeatures: "Toutes les fonctions", viewMode: "Mode d'affichage", atmosphere: "Atmosphère, terre et espace", models: "Modèles de prévision", calculators: "Scores et calculateurs", explore: "Explorer et planifier",
    tripPlanner: "Planificateur de voyage", commute: "Départ trajet", historical: "Historique météo", from: "De", to: "À", departure: "Départ", travelTime: "Durée du trajet", hours: "Heures", minutes: "Minutes", planTrip: "Planifier", searchPlace: "Rechercher un lieu", distance: "Distance", straightLine: "à vol d'oiseau", arrival: "Arrivée", packing: "Conseil bagages", hazards: "Attention", bestDeparture: "Flexible ? Meilleur départ", runnerUp: "Autres créneaux", pastDate: "Date passée", climateMonth: "Mois climatique", lookUp: "Rechercher", summarize: "Résumer", loading: "Chargement…",
  },
  ml: {
    today: "ഇന്ന്", highlights: "ഇന്നത്തെ പ്രധാന വിവരങ്ങൾ", goodDayFor: "ഇന്ന് നല്ലത്…",
    thisWeek: "ഈ ആഴ്ച", next14: "അടുത്ത 14 ദിവസം", radar: "മഴ റഡാർ",
    planAhead: "മുൻകൂട്ടി ആസൂത്രണം", settings: "ക്രമീകരണങ്ങൾ", theme: "തീം", windUnit: "കാറ്റിന്റെ യൂണിറ്റ്",
    outlook: "പ്രവചനം", density: "സാന്ദ്രത", animations: "ആനിമേഷനുകൾ", accent: "ആക്സന്റ്",
    language: "ഭാഷ", alerts: "മഴ/മഞ്ഞ് അലേർട്ടുകൾ", notifyMe: "എന്നെ അറിയിക്കുക",
    alertsOn: "ഓൺ — ഓഫാക്കാൻ തൊടുക", searchPlaceholder: "സ്ഥലങ്ങൾ തിരയുക ...",
    feelsLike: "അനുഭവപ്പെടുന്നത്", updated: "പുതുക്കി", saved: "സംരക്ഷിച്ചു",
    refresh: "കാലാവസ്ഥ പുതുക്കുക", share: "കാലാവസ്ഥ സംഗ്രഹം പങ്കിടുക",
    shareLink: "ഈ കാഴ്ചയുടെ ലിങ്ക് പകർത്തുക", embed: "എംബെഡ് കോഡ് പകർത്തുക",
    voice: "പ്രവചനം ഉറക്കെ വായിക്കുക", stopVoice: "വായന നിർത്തുക",
    install: "ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക", bestWindow: "പുറത്തിറങ്ങാൻ ഏറ്റവും നല്ല സമയം",
    tomorrow: "നാളെ", stargazing: "ഇന്ന് രാത്രി നക്ഷത്രനിരീക്ഷണം",
    photography: "ഫോട്ടോഗ്രഫി വെളിച്ചം", solarGarden: "സൗരോർജ്ജവും പൂന്തോട്ടവും",
    totals: "മഴയും മഞ്ഞും ആകെ", compareHistory: "താരതമ്യം…",
    yesterday: "ഇന്നലെ", lastYear: "കഴിഞ്ഞ വർഷം ഈ ദിവസം",
    customAlerts: "ഇഷ്ടാനുസൃത അലേർട്ടുകൾ (ആപ്പ് തുറന്നിരിക്കുമ്പോൾ)",
    alertTempBelow: "താപനില °C-ൽ താഴെ", alertTempAbove: "താപനില °C-ന് മുകളിൽ",
    alertRainChance: "മഴ സാധ്യത %-ന് മുകളിൽ", chartTitle: "അടുത്ത 24 മണിക്കൂർ",
    play: "റഡാർ ആനിമേഷൻ പ്ലേ ചെയ്യുക", pause: "റഡാർ ആനിമേഷൻ നിർത്തുക",
    forecastUnavailable: "പ്രവചനം ലഭ്യമല്ല", simple: "ലളിതം", allFeatures: "എല്ലാ ഫീച്ചറുകളും", viewMode: "കാഴ്ച മോഡ്", atmosphere: "അന്തരീക്ഷം, ഭൂമി, ബഹിരാകാശം", models: "പ്രവചന മോഡലുകൾ", calculators: "സ്കോറുകളും കാൽക്കുലേറ്ററുകളും", explore: "പര്യവേക്ഷണം & ആസൂത്രണം",
    tripPlanner: "യാത്രാ പ്ലാനർ", commute: "യാത്രാ പുറപ്പെടൽ", historical: "ചരിത്ര കാലാവസ്ഥ", from: "എവിടെ നിന്ന്", to: "എവിടേക്ക്", departure: "പുറപ്പെടൽ", travelTime: "യാത്രാ സമയം", hours: "മണിക്കൂർ", minutes: "മിനിറ്റ്", planTrip: "യാത്ര ആസൂത്രണം ചെയ്യുക", searchPlace: "സ്ഥലം തിരയുക", distance: "ദൂരം", straightLine: "നേർരേഖാ ദൂരം", arrival: "എത്തിച്ചേരൽ", packing: "പാക്കിംഗ് നിർദ്ദേശം", hazards: "ശ്രദ്ധിക്കുക", bestDeparture: "സമയം മാറ്റാമോ? മികച്ച പുറപ്പെടൽ", runnerUp: "മറ്റ് സമയങ്ങൾ", pastDate: "കഴിഞ്ഞ തീയതി", climateMonth: "കാലാവസ്ഥാ മാസം", lookUp: "നോക്കുക", summarize: "സംഗ്രഹിക്കുക", loading: "ലോഡ് ചെയ്യുന്നു…",
  },
};

export function t(lang, key) {
  return STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
}

export function languageKeys() {
  return Object.fromEntries(
    Object.entries(STRINGS).map(([lang, strings]) => [lang, Object.keys(strings).sort()]));
}
