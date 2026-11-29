export const NAVIGATION_ITEMS = [
  { id: "pont", label: "Pont", title: "Pont du navire", subtitle: "Vue d’ensemble des îles et reprise du cap", icon: "ShipWheel" },
  { id: "iles", label: "Îles", title: "Mes îles", subtitle: "Commencer et retrouver une mémoire projet", icon: "Map" },
  { id: "vigie", label: "Vigie", title: "La Vigie", subtitle: "Alertes et échéances de toutes les îles", icon: "Bell" },
  { id: "escales", label: "Escales", title: "Escales", subtitle: "Préparer et enregistrer une réunion", icon: "Anchor" },
  { id: "journal", label: "Journal", title: "Journal de bord", subtitle: "Relire le compte rendu et conserver le contexte", icon: "BookOpen" },
  { id: "besoins", label: "Besoins", title: "Besoins du projet", subtitle: "Ce qui manque pour avancer : informations, ressources et attentes", icon: "ClipboardList" },
  { id: "coffre", label: "Coffre", title: "Coffre", subtitle: "Déposer, classer et retrouver les documents", icon: "FolderOpen" },
  { id: "longuevue", label: "Longue-vue", title: "Longue-vue", subtitle: "Rechercher dans les mémoires des projets", icon: "Telescope" },
  { id: "manoeuvres", label: "Manœuvres", title: "Manœuvres", subtitle: "Suivre les tâches, leurs responsables et leur avancement", icon: "Sailboat" },
  { id: "caps", label: "Caps validés", title: "Caps validés", subtitle: "Retrouver les décisions confirmées", icon: "Compass" },
];
export const WORKDAY_FLOW = ["pont", "iles", "escales", "journal", "caps", "besoins", "manoeuvres", "coffre", "longuevue"];
const TOOLS = [
  { id: "reglages", label: "Paramètres", title: "Paramètres", subtitle: "Affichage et vérification des services locaux" },
  { id: "aide", label: "Aide", title: "Prendre en main Vogue Marry", subtitle: "Du projet à la réunion, puis aux décisions et aux actions" },
];
export function navigationItem(id) {
  return [...NAVIGATION_ITEMS, ...TOOLS].find((item) => item.id === id) || NAVIGATION_ITEMS[0];
}
export function dailyNeighbours(id) {
  const index = WORKDAY_FLOW.indexOf(id);
  return {
    previous: index > 0 ? navigationItem(WORKDAY_FLOW[index - 1]) : null,
    next: index >= 0 && index < WORKDAY_FLOW.length - 1 ? navigationItem(WORKDAY_FLOW[index + 1]) : null,
  };
}
