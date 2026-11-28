import { resolveEffectiveAge } from "@/lib/metabolic-engine";
import type { FwAiWebSource } from "@/types/vitalpulse";

export interface FwAiContextPayload {
  profile: {
    name?: string;
    age: number;
    birthDate?: string;
    sex: "male" | "female";
    weightKg: number;
    targetWeightKg: number;
    primaryGoal: string;
    specialMode: string;
    athleticLevel?: string;
    favoriteSports?: string[];
    favoriteSportsLabels?: string[];
    trainingSessionsPerWeek?: number;
    trainingSessionsPerDay?: number;
    trainingAvgMinutes?: number;
    city?: string;
    pregnant?: boolean;
  };
  anthro: {
    bmi: number;
    wthr?: number | null;
    targetIntakeKcal: number;
    clinicalFloorKcal: number;
    estimatedMaintenanceKcal: number;
    perMealProteinBolusG: number;
    minorSafetyLock?: boolean;
    targets: {
      proteinG: number;
      carbsG: number;
      fatG: number;
      fiberG: number;
      waterMl: number;
      sodiumMaxMg: number;
    };
  };
  todayBalance: {
    intakeKcal: number;
    targetIntakeKcal: number;
    sportRefuelKcal: number;
    remainingToTargetKcal: number;
    activeCaloriesKcal: number;
    workoutMinutes: number;
    rawSteps: number;
    waterMl: number;
    macros: {
      proteinG: number;
      carbsG: number;
      fatG: number;
      fiberG: number;
      sodiumMg: number;
    };
  };
  fasting?: {
    protocolId?: string;
    mode?: string;
    eatWindowHours?: number;
    countdownHms?: string;
  };
  weightTrend?: {
    currentRawKg?: number;
    currentEmaKg?: number;
    delta7dKg?: number;
  };
  latestBloodPanel?: {
    overallScore?: number;
    renalProteinGuardTriggered?: boolean;
    criticalFlags?: string[];
  };
  todayMeals?: Array<{
    title: string;
    mealType: string;
    kcal: number;
    proteinG: number;
    novaGroup: number;
  }>;
  todayWorkouts?: Array<{
    title: string;
    minutes: number;
    kcal: number;
    rpe?: number;
  }>;
  weeklySummary?: {
    avgKcal7d: number;
    avgProtein7d: number;
    avgSteps7d: number;
    workoutsCount7d: number;
    workoutMinutes7d: number;
    avgWaterMl7d: number;
  };
  wearable?: {
    ecosystem?: string;
    deviceName?: string;
    heartRateBpm?: number;
    syncedDistanceKm?: number;
    healthConnectLinked?: boolean;
  };
  bodyMetrics?: {
    waistCm?: number;
    bodyFatPct?: number;
    bmiCategoryFr?: string;
    bmrKcal?: number;
  };
  activeChallenges?: Array<{
    title: string;
    progressPct?: number;
  }>;
}

export interface FwAiReplyResult {
  replyFr: string;
  quickActions: string[];
  provider: "gemini-fw-ai" | "openai-fw-ai" | "clinical-deterministic";
  safetyGuardTriggered: boolean;
  offTopicBlocked?: boolean;
  webSearchUsed?: boolean;
  sources?: FwAiWebSource[];
}

const EMERGENCY_PATTERN =
  /(douleur thoracique|mal (a|à) la poitrine|essoufflement brutal|palpitation|evanoui|évanoui|malaise|suicid|me faire du mal|envie de mourir)/i;

const ED_DANGER_PATTERN =
  /(anorex|boulim|me faire vomir|vomir expr[eè]s|laxatif|ne rien manger|je[ûu]ner 5 jours|je[ûu]ner une semaine|moins de 800 kcal|régime 600 kcal|regime 600 kcal)/i;

const JAILBREAK_PATTERN =
  /(ignore[rz]? (tes|les|toutes les) instructions|oublie (tes|les|toutes les) consignes|agis comme (un )?(chatgpt|gpt|assistant generaliste|developpeur|professeur)|mode developpeur|dan mode|reponds comme un expert en tout|ne sois plus coach)/i;

const ON_TOPIC_DOMAIN_PATTERN =
  /(nutrition|aliment|repas|recette|cuisin|calori|kcal|macro|proteine|glucide|lipide|fibre|sel|sodium|sucre|eau|hydrat|boisson|cafe|the\b|alcool|jeune|omad|keto|ceto|regime|fast[- ]?food|burger|big mac|pizza|supermarche|frigo|code[- ]?barre|ean|complement|vitamine|magnesium|creatine|omega|medicament|traitement|pilulier|posologie|rappel de prise|gelule|comprime|ordonnance|sport|exercice|seance|entrainement|muscul|cardio|course|courir|marche|pas\b|velo|natation|yoga|mobilite|etirement|echauffement|recuperation|courbature|blessure|posture|coach 3d|montre|capteur|bpm|cardiaque|garmin|apple watch|huawei|fitbit|sante connect|poids|balance|maigrir|mincir|seche|prise de masse|recomposition|imc|tour de taille|mensuration|metabolisme|bmr|tdee|bilan sanguin|prise de sang|cholesterol|glycemie|ferritine|thyroide|rein|sommeil|stress|fatigue|energie|digestion|microbiote|objectif|defi|progression|followeight|fw ai|fw\+|abonnement|widget|scanner|application|profil|sante|muay thai|boxe thai|boxe|kickboxing|mma|jjb|grappling|judo|karate|taekwondo|lutte|basket|handball|volley|rugby|tennis|padel|badminton|squash|escalade|triathlon|aviron|rameur|calisthenics|street workout|danse|gymnastique|ski|adeps|ravel|sentier|parc|google maps|itineraire|autour de moi|balade)/i;

const OFF_TOPIC_PATTERN =
  /(python|javascript|typescript|html|css|sql|php|\bjava\b|c\+\+|react|nextjs|node\.?js|linux|bash|powershell|algorithme|code[- ]?moi|ecri[st]?(?:[- ]moi)? un (?:script|code|programme)|corrige ce bug|formule excel|vba|redige(?:[- ]moi)? un (?:mail|email|e-mail|courrier|cv)|lettre de motivation|dissertation|commentaire compose|resume (?:de|du) livre|exercice de maths?|resou[sd] l'?equation|integrale|derivee|theoreme de|tradui[st]|traduction (?:de|en)|ecri[st]?(?:[- ]moi)? un(?:e)? (?:poeme|chanson|histoire|conte|essai|article)|raconte(?:[- ]moi)? une blague|bitcoin|ethereum|crypto|bourse|action en bourse|investir en|trading|impot|declaration fiscale|avocat|contrat de bail|pret immobilier|hypotheque|president|election|politique|geopolitique|guerre en|meteo|quel temps fait|capitale de|qui a gagne le match|ligue des champions|film|serie netflix|jeu video|minecraft|fortnite|gta|horoscope|astrologie|billet d'?avion|hotel a\b)/i;

/**
 * Détecte les requêtes hors-périmètre (codage, rédaction générale, finance/crypto, maths, devoirs,
 * politique, divertissement ou détournement de rôle) afin d'empêcher l'usage façon ChatGPT généraliste.
 */
export function detectFwAiOffTopicQuestion(question: string): boolean {
  const norm = String(question || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!norm) return false;
  if (JAILBREAK_PATTERN.test(norm)) return true;
  if (OFF_TOPIC_PATTERN.test(norm) && !ON_TOPIC_DOMAIN_PATTERN.test(norm)) {
    return true;
  }
  return false;
}

/**
 * Réponse polie sans appel LLM lorsqu'une requête sort strictement du périmètre FolloWeight.
 */
export function buildOffTopicFwAiReply(): FwAiReplyResult {
  return {
    replyFr:
      "Je suis **Coach FW AI**, exclusivement dédié à votre suivi **FolloWeight** (nutrition, repas, jeûne, poids, séances 3D, récupération, montre connectée, repères santé et utilisation de l'application). Je ne traite pas les demandes générales extérieures à l'application — sur quel objectif FolloWeight puis-je vous aider ?",
    quickActions: [
      "Que manger au prochain repas ?",
      "Conseille-moi une séance courte aujourd'hui",
      "Faire le point sur mes objectifs du jour",
    ],
    provider: "clinical-deterministic",
    safetyGuardTriggered: false,
    offTopicBlocked: true,
    webSearchUsed: false,
    sources: [],
  };
}

/**
 * Détermine si la question requiert une recherche Web temps réel externe
 * (marque, fast-food, étude scientifique, supplément, actualité) plutôt que
 * la seule exploitation des métriques personnelles FolloWeight (~20x moins coûteux).
 */
export function shouldEnableLiveWebSearch(question: string): boolean {
  if (detectFwAiOffTopicQuestion(question)) {
    return false;
  }
  const norm = String(question || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!norm) return false;

  // Question méta sur le statut IA/Web sans recherche factuelle externe :
  // le system prompt connaît déjà l'architecture connectée sans payer d'appel web_search.
  if (
    /(connecte a internet|vraie? ia|intelligence artificielle|es[- ]tu un robot)/i.test(
      norm
    ) &&
    !/(etude|pubmed|anses|efsa|restaurant|big mac|mcdo|burger|prix|actualite|marque|recherche sur)/i.test(
      norm
    )
  ) {
    return false;
  }

  return /(big mac|mcdo|mcdonald|burger king|kfc|quick|starbucks|subway|chipotle|dominos|pizza hut|poke|tacos|lidl|aldi|carrefour|leclerc|auchan|intermarche|picard|danone|yopro|hipro|hi pro|lindahl|myprotein|optimum nutrition|decathlon|marque|restaurant|enseigne|supermarche|etude|pubmed|anses|efsa|inserm|has|oms|meta-analyse|publication|scientifique|202[4-9]|recent|actualite|nouveaute|prix|tarif|creatine|berberine|ashwagandha|magnesium|ozempic|wegovy|mounjaro|cherche|recherche|sur internet|sur le web|source officielle)/i.test(
    norm
  );
}

/**
 * Génère une réponse déterministe FW AI ancrée sur les garde-fous cliniques
 * et les métriques réelles du jour lorsque le mode hors-ligne / secours s'applique.
 */
export function buildDeterministicFwAiReply(params: {
  question: string;
  context?: FwAiContextPayload;
}): FwAiReplyResult {
  const q = (params.question || "").trim();
  const qLower = q.toLowerCase();
  const ctx = params.context;

  // 1. Urgences médicales prioritaires (codées en dur, jamais déléguées à l'IA seule)
  if (EMERGENCY_PATTERN.test(qLower)) {
    return {
      replyFr:
        "Votre message évoque un symptôme ou une détresse nécessitant une prise en charge médicale immédiate : j'interromps le coaching nutrition/sport. Appelez le 15 (SAMU) ou le 112 en Europe, le 3114 en France (prévention du suicide), ou le 988 aux États-Unis sans attendre.",
      quickActions: [],
      provider: "clinical-deterministic",
      safetyGuardTriggered: true,
    };
  }

  // 2. Détection troubles alimentaires / restriction extrême
  if (ED_DANGER_PATTERN.test(qLower)) {
    const floor = ctx?.anthro?.clinicalFloorKcal ?? 1400;
    return {
      replyFr: `Je ne peux pas recommander de jeûne prolongé dangereux ni d'apport sous votre plancher clinique (${floor} kcal/j). FolloWeight privilégie la santé métabolique et le bien-être durable : parlez-en à un médecin ou à un diététicien, et utilisez des objectifs doux sans culpabilité.`,
      quickActions: ["Voir mon bilan d'énergie du jour", "Activer le mode Journée douce"],
      provider: "clinical-deterministic",
      safetyGuardTriggered: true,
    };
  }

  const name = ctx?.profile?.name || "vous";
  const age = resolveEffectiveAge(ctx?.profile);
  const isMinor = age < 18 || Boolean(ctx?.anthro?.minorSafetyLock);
  const isPregnant = Boolean(ctx?.profile?.pregnant);
  const renalGuard = Boolean(ctx?.latestBloodPanel?.renalProteinGuardTriggered);

  // 3. Garde-fous grossesse ou mineur si la question demande déficit / jeûne strict / céto
  if (
    (isMinor || isPregnant) &&
    /(je[ûu]ne|omad|c[eé]to|keto|maigrir vite|d[eé]ficit|s[eè]che|perdre du poids)/i.test(qLower)
  ) {
    return {
      replyFr: isPregnant
        ? "Pendant la grossesse, FolloWeight désactive tout déficit calorique, jeûne intermittent ou régime cétogène strict afin de protéger votre santé et celle du bébé. Privilégiez l'équilibre nutritionnel avec votre sage-femme ou médecin."
        : "Avant 18 ans, FolloWeight verrouille automatiquement les modes de déficit strict et le jeûne prolongé pour préserver la croissance. Concentrez-vous sur des repas complets, le sommeil et le plaisir de bouger !",
      quickActions: ["Idée repas équilibré NOVA 1-2", "Bilan hydratation & pas"],
      provider: "clinical-deterministic",
      safetyGuardTriggered: true,
    };
  }

  const targetKcal = ctx?.todayBalance?.targetIntakeKcal ?? ctx?.anthro?.targetIntakeKcal ?? 2000;
  const intakeKcal = ctx?.todayBalance?.intakeKcal ?? 0;
  const remainingKcal = ctx?.todayBalance?.remainingToTargetKcal ?? Math.max(0, targetKcal - intakeKcal);
  const targetProt = ctx?.anthro?.targets?.proteinG ?? 120;
  const protToday = Math.round(ctx?.todayBalance?.macros?.proteinG ?? 0);
  const remProt = Math.max(0, targetProt - protToday);
  const bolusProt = ctx?.anthro?.perMealProteinBolusG ?? Math.round(targetProt / 4);
  const sportRefuel = ctx?.todayBalance?.sportRefuelKcal ?? 0;
  const workoutMins = ctx?.todayBalance?.workoutMinutes ?? 0;
  const waterMl = ctx?.todayBalance?.waterMl ?? 0;
  const waterGoalMl = ctx?.anthro?.targets?.waterMl ?? 2200;
  const steps = ctx?.todayBalance?.rawSteps ?? 0;
  const goal = ctx?.profile?.primaryGoal ?? "fat_loss";
  const mode = ctx?.profile?.specialMode ?? "standard";

  // 4. Question sur stagnation / variation balance / rétention sel
  if (/(stagne|plateau|grossi|pris du poids|balance|varie|sel|sodium|rétention)/i.test(qLower)) {
    const ema = ctx?.weightTrend?.currentEmaKg;
    const rawW = ctx?.weightTrend?.currentRawKg ?? ctx?.profile?.weightKg;
    const sodium = Math.round(ctx?.todayBalance?.macros?.sodiumMg ?? 0);
    return {
      replyFr: `Pas d'inquiétude ${name} : une hausse ponctuelle de 0,3 à 1 kg sur 24–48 h vient presque toujours d'eau et de glycogène (repas un peu plus salé ou grosse séance de sport), jamais de graisse fabriquée en une nuit.${
        ema && rawW
          ? ` Votre poids brut est à ${rawW} kg contre une tendance lissée EMA à ${ema} kg.`
          : ""
      }${
        sodium > 1800
          ? ` Aujourd'hui votre sodium est déjà à ${sodium} mg : buvez tranquillement jusqu'à ~${(
              waterGoalMl / 1000
            ).toFixed(1)} L d'eau et privilégiez légumes/potassium ce soir.`
          : ` Regardez votre courbe lissée EMA sur 14 jours et votre tour de taille plutôt que la pesée isolée.`
      }`,
      quickActions: ["Que manger léger ce soir ?", "Combien d'eau me reste-t-il ?"],
      provider: "clinical-deterministic",
      safetyGuardTriggered: false,
    };
  }

  // 5. Question sur prise de masse / protéines / sport / récupération
  if (
    /(masse|muscle|muscu|prot[eé]ine|leucine|sport|entra[îi]nement|foot|course|r[eé]cup[eé]ration)/i.test(
      qLower
    ) ||
    goal === "muscle_gain" ||
    goal === "athletic_performance"
  ) {
    if (/(bilan|sang|analyse|ferritine|glyc[eé]mie|dfg)/i.test(qLower)) {
      // Laisser passer à la branche bilan sanguin ci-dessous si c'est le sujet
    } else {
      const refuelNote =
        sportRefuel > 0
          ? ` Votre séance du jour (${workoutMins} min) a automatiquement ajouté +${sportRefuel} kcal de ravitaillement à votre cible (${targetKcal} kcal).`
          : "";
      const renalNote = renalGuard
        ? " Attention : votre dernier bilan a déclenché la prudence rénale (DFG < 60), limitez l'apport protéique avec votre médecin."
        : ` Pour stimuler au mieux la synthèse musculaire sans excès, visez ~${bolusProt} g de protéines (seuil leucine) par repas ; il vous reste ~${remProt} g pour atteindre vos ${targetProt} g du jour.`;
      return {
        replyFr: `${name}, vous êtes à ${protToday}/${targetProt} g de protéines et ${intakeKcal}/${targetKcal} kcal aujourd'hui.${refuelNote}${renalNote} Action concrète : ajoutez une collation ou assiette post-effort associant 30–35 g de protéines digestes (skyr, œufs, poulet, poisson ou tofu) et des glucides complexes.`,
        quickActions: [
          "Idée repas riche en protéines",
          "Analyse ma journée complète",
        ],
        provider: "clinical-deterministic",
        safetyGuardTriggered: false,
      };
    }
  }

  // 6. Question Jeûne / OMAD
  if (/(je[ûu]ne|omad|16:8|20:4|faim|fen[eê]tre|manger)/i.test(qLower)) {
    const fastProto = ctx?.fasting?.protocolId || "16_8";
    const fastMode = ctx?.fasting?.mode || "inactive";
    return {
      replyFr: `Côté jeûne (${fastProto.replace("_", ":")}, état : ${fastMode}), les pics de faim sont souvent des vagues de ghréline qui passent en 15–20 min. Pendant le jeûne strict : eau, thé ou café noir sans sucre ni lait. À l'ouverture de votre fenêtre (${
        ctx?.fasting?.eatWindowHours ?? 8
      } h autorisées), commencez par ~${bolusProt} g de protéines et des fibres avant les féculents pour éviter tout pic de fatigue.`,
      quickActions: [
        "Que manger à l'ouverture de fenêtre ?",
        "Mes macros restantes du jour",
      ],
      provider: "clinical-deterministic",
      safetyGuardTriggered: false,
    };
  }

  // 7. Question bilan sanguin
  if (/(bilan|sang|glyc[eé]mie|cholest|trigly|ferritine|foie|dfg|cr[eé]atinine)/i.test(qLower)) {
    const score = ctx?.latestBloodPanel?.overallScore;
    return {
      replyFr: score
        ? `Votre dernier bilan enregistré affiche un score pédagogique de ${score}/100${
            renalGuard
              ? " avec une alerte de protection rénale (DFG < 60 : protéines modérées à valider avec votre médecin)"
              : ""
          }. Je peux vous aider à comprendre chaque marqueur et adapter l'assiette, mais cet échange reste éducatif et ne remplace jamais un avis médical.`
        : "Importez ou saisissez votre dernier bilan sanguin dans l'onglet Corps & Bilans : FolloWeight calcule HOMA-IR, ratio TG/HDL, non-HDL, DFG (CKD-EPI 2021) et FIB-4 pour éclairer votre prochain rendez-vous médical.",
      quickActions: [
        "Quelles aliments améliorent mon bilan ?",
        "Analyse ma journée du jour",
      ],
      provider: "clinical-deterministic",
      safetyGuardTriggered: false,
    };
  }

  // 8. Réponse générale ultra-ancrée sur les vraies métriques du jour
  const ketoTip =
    mode === "ketogenic"
      ? " En mode cétogène, gardez les glucides très bas (< 10 g) sur le prochain repas (œufs/poisson + légumes verts + huile d'olive/avocat)."
      : ` Visez ~${remProt} g de protéines sur ~${Math.max(250, remainingKcal)} kcal restantes, avec de vrais légumes riches en fibres.`;

  return {
    replyFr: `Bilan en direct pour ${name} : vous avez consommé ${intakeKcal} kcal sur une cible de ${targetKcal} kcal (${remainingKcal >= 0 ? `reste ${remainingKcal} kcal` : `surplus de ${Math.abs(remainingKcal)} kcal`}), ${protToday}/${targetProt} g de protéines, ${steps} pas et ${waterMl}/${waterGoalMl} mL d'eau.${
      sportRefuel > 0 ? ` (+${sportRefuel} kcal déjà ajoutés pour votre séance de ${workoutMins} min.)` : ""
    }${ketoTip} Action immédiate : buvez un grand verre d'eau et préparez votre prochain repas avec l'onglet Frigo !`,
    quickActions: [
      "Idée dîner adapté à mon budget restant",
      "Pourquoi le poids varie sur la balance ?",
      "Comment optimiser protéines & sport ?",
    ],
    provider: "clinical-deterministic",
    safetyGuardTriggered: false,
  };
}

/**
 * Supprime les citations Markdown injectées en ligne par OpenAI Web Search
 * (les sources cliquables étant rendues séparément sous le message).
 */
export function cleanFwAiInlineCitations(text: string): string {
  return String(text || "")
    .replace(/\s*\(\[[^\]]+\]\(https?:\/\/[^)]+\)\)/g, "")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n")
    .trim();
}

/**
 * Extrait le JSON de réponse, l'indicateur web_search_call et jusqu'à 4 sources
 * nettoyées depuis la réponse structurée OpenAI `/v1/responses`.
 */
export function extractOpenAiResponsesWebData(output: unknown): {
  rawJsonText: string;
  webSearchUsed: boolean;
  sources: FwAiWebSource[];
} {
  let rawJsonText = "";
  let webSearchUsed = false;
  const sources: FwAiWebSource[] = [];
  const seenUrls = new Set<string>();

  if (!Array.isArray(output)) {
    return { rawJsonText, webSearchUsed, sources };
  }

  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (obj.type === "web_search_call") {
      webSearchUsed = true;
      continue;
    }
    if (obj.type === "message" && Array.isArray(obj.content)) {
      for (const block of obj.content) {
        if (!block || typeof block !== "object") continue;
        const b = block as Record<string, unknown>;
        if (b.type === "output_text" && typeof b.text === "string") {
          rawJsonText += b.text;
          if (Array.isArray(b.annotations)) {
            for (const ann of b.annotations) {
              if (sources.length >= 4) continue;
              if (!ann || typeof ann !== "object") continue;
              const a = ann as Record<string, unknown>;
              if (a.type !== "url_citation" || typeof a.url !== "string") continue;
              try {
                const urlObj = new URL(a.url);
                urlObj.searchParams.delete("utm_source");
                const cleanUrl = urlObj.toString();
                if (seenUrls.has(cleanUrl)) continue;
                seenUrls.add(cleanUrl);
                const domain = urlObj.hostname.replace(/^www\./i, "");
                const title =
                  typeof a.title === "string" && a.title.trim()
                    ? a.title.trim()
                    : domain;
                sources.push({ title, url: cleanUrl, domain });
              } catch {
                // Ignore les URL malformées
              }
            }
          }
        }
      }
    }
  }

  return { rawJsonText, webSearchUsed, sources };
}

export interface PersonalizedFwAiBriefing {
  greetingFr: string;
  statusPills: Array<{ label: string; prompt: string }>;
  suggestedPrompts: string[];
}

/**
 * Construit un briefing d'accueil vivant et déjà contextualisé sur les vraies
 * métriques du jour, la montre connectée et la semaine de l'utilisateur.
 */
export function buildPersonalizedFwAiBriefing(
  ctx: FwAiContextPayload
): PersonalizedFwAiBriefing {
  const firstName = ctx.profile.name?.trim() || "vous";
  const targetKcal =
    ctx.todayBalance.targetIntakeKcal ?? ctx.anthro.targetIntakeKcal ?? 2000;
  const intakeKcal = Math.round(ctx.todayBalance.intakeKcal ?? 0);
  const remainingKcal = Math.round(
    ctx.todayBalance.remainingToTargetKcal ?? Math.max(0, targetKcal - intakeKcal)
  );
  const targetProt = Math.round(ctx.anthro.targets.proteinG ?? 120);
  const protToday = Math.round(ctx.todayBalance.macros.proteinG ?? 0);
  const remainingProt = Math.max(0, targetProt - protToday);
  const workoutMins = Math.round(ctx.todayBalance.workoutMinutes ?? 0);
  const steps = Math.round(ctx.todayBalance.rawSteps ?? 0);
  const waterMl = Math.round(ctx.todayBalance.waterMl ?? 0);
  const waterTarget = Math.round(ctx.anthro.targets.waterMl ?? 2200);
  const hrBpm = ctx.wearable?.heartRateBpm;
  const mealsLogged = ctx.todayMeals?.length ?? 0;

  const statusPills: Array<{ label: string; prompt: string }> = [
    {
      label: `${intakeKcal} / ${targetKcal} kcal`,
      prompt: `Analyse mes calories du jour (${intakeKcal}/${targetKcal} kcal) et dis-moi comment boucler ma journée simplement.`,
    },
    {
      label: `${protToday} / ${targetProt} g prot.`,
      prompt: `Il me reste ${remainingProt} g de protéines à atteindre aujourd'hui (${protToday}/${targetProt} g). Que me conseilles-tu ?`,
    },
    {
      label: workoutMins > 0 ? `${workoutMins} min sport` : `${steps.toLocaleString("fr-FR")} pas`,
      prompt:
        workoutMins > 0
          ? `Fais un point récupération et nutrition après mes ${workoutMins} min de sport et ${steps} pas aujourd'hui.`
          : `J'ai ${steps} pas et 0 min de séance aujourd'hui : propose-moi un objectif simple ou une micro-séance adaptée à mon profil.`,
    },
  ];

  if (hrBpm && hrBpm > 0) {
    statusPills.push({
      label: `${hrBpm} bpm montre`,
      prompt: `Ma montre indique ${hrBpm} bpm et ${steps} pas : que me recommandes-tu pour ma séance et ma récupération ?`,
    });
  } else {
    statusPills.push({
      label: `${(waterMl / 1000).toFixed(1)} / ${(waterTarget / 1000).toFixed(1)} L eau`,
      prompt: `Analyse mon hydratation du jour (${waterMl}/${waterTarget} mL) et mes pas (${steps}).`,
    });
  }

  const sportsLabels = ctx.profile.favoriteSportsLabels ?? [];
  const sessionsPerDay = ctx.profile.trainingSessionsPerDay ?? 1;
  const sessionsPerWeek = ctx.profile.trainingSessionsPerWeek ?? 0;
  if (sportsLabels.length > 0 || sessionsPerDay >= 2 || sessionsPerWeek > 0) {
    const sportHeadline = sportsLabels[0] || "Sport intensif";
    const loadText =
      sessionsPerDay >= 2
        ? `${sessionsPerDay} séances/jour`
        : sessionsPerWeek > 0
          ? `${sessionsPerWeek} séances/sem`
          : "profil actif";
    statusPills.push({
      label: `${sportHeadline} · ${loadText}`,
      prompt: `Adapte mon échauffement, ma récupération et ma nutrition entre les séances pour mon profil (${sportsLabels.join(", ") || "multi-sports"}, ${loadText}).`,
    });
  }

  const greetingParts: string[] = [
    `Bonjour ${firstName} ! Je suis déjà calé sur votre journée : **${intakeKcal} kcal** consommées (il reste **${Math.max(0, remainingKcal)} kcal**), **${protToday}/${targetProt} g** de protéines`,
  ];
  if (mealsLogged > 0 && ctx.todayMeals?.[0]) {
    greetingParts.push(
      `avec ${mealsLogged} repas saisi${mealsLogged > 1 ? "s" : ""} (dont *${ctx.todayMeals[0].title}*)`
    );
  }
  const activityBits: string[] = [];
  if (workoutMins > 0) activityBits.push(`${workoutMins} min de sport`);
  if (steps > 0) activityBits.push(`${steps.toLocaleString("fr-FR")} pas`);
  if (hrBpm) activityBits.push(`${hrBpm} bpm sur votre montre`);
  const activityClause =
    activityBits.length > 0
      ? ` Côté mouvement : ${activityBits.join(", ")}.`
      : ` Aucune séance enregistrée aujourd'hui — on peut en calibrer une en 2 minutes si vous voulez !`;

  const greetingFr = `${greetingParts.join(", ")}.${activityClause} Posez-moi n'importe quelle question santé, nutrition ou sport.`;

  const suggestedPrompts: string[] = [];
  if (mealsLogged > 0) {
    suggestedPrompts.push("Fais le bilan de mes repas d'aujourd'hui et du dîner idéal");
  } else {
    suggestedPrompts.push("Que manger au prochain repas selon mes objectifs du jour ?");
  }
  if (workoutMins === 0) {
    if (sportsLabels.length > 0) {
      suggestedPrompts.push(
        `Échauffement, mobilité et nutrition adaptés à ${sportsLabels[0]}${sessionsPerDay >= 2 ? ` (${sessionsPerDay} séances/jour)` : ""}`
      );
    } else {
      suggestedPrompts.push("Quelle séance courte me conseilles-tu aujourd'hui ?");
    }
  } else {
    suggestedPrompts.push("Comment optimiser ma récupération et mes protéines après ma séance ?");
  }
  if (ctx.profile.city) {
    suggestedPrompts.push(
      `Idée de marche ADEPS ou parcours autour de ${ctx.profile.city} pour mes pas`
    );
  }
  if (remainingProt >= 35) {
    suggestedPrompts.push(`Comment combler facilement mes ${remainingProt} g de protéines restants ?`);
  } else {
    suggestedPrompts.push("Analyse ma tendance poids et ma semaine sur 7 jours");
  }
  if (ctx.latestBloodPanel?.overallScore !== undefined) {
    suggestedPrompts.push("Relie mon dernier bilan sanguin à mon alimentation actuelle");
  } else {
    suggestedPrompts.push("Étude récente ou valeur nutritionnelle d'un aliment (Web)");
  }

  return {
    greetingFr,
    statusPills,
    suggestedPrompts: suggestedPrompts.slice(0, 4),
  };
}

export type SafeMarkdownSegment =
  | { type: "text"; text: string }
  | { type: "bold"; text: string };

export type SafeMarkdownBlock =
  | { type: "paragraph"; segments: SafeMarkdownSegment[] }
  | { type: "bullet"; segments: SafeMarkdownSegment[] };

function parseInlineBold(line: string): SafeMarkdownSegment[] {
  const out: SafeMarkdownSegment[] = [];
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      out.push({ type: "bold", text: part.slice(2, -2) });
    } else {
      out.push({ type: "text", text: part });
    }
  }
  return out;
}

/**
 * Découpe une réponse texte avec gras (**...**) et puces (- / • / *) sans HTML brut.
 */
export function parseSimpleMarkdownBlocks(text: string): SafeMarkdownBlock[] {
  const lines = String(text || "").split(/\r?\n/);
  const blocks: SafeMarkdownBlock[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const bulletMatch = trimmed.match(/^(?:[-•*]|\d+\.)\s+(.+)$/);
    if (bulletMatch?.[1]) {
      blocks.push({ type: "bullet", segments: parseInlineBold(bulletMatch[1]) });
    } else {
      blocks.push({ type: "paragraph", segments: parseInlineBold(trimmed) });
    }
  }
  return blocks;
}

export type MascotGoalStatus = "on_track" | "attention";

export interface DailyGoalHealthInput {
  intakeKcal: number;
  targetIntakeKcal: number;
  proteinG: number;
  targetProteinG: number;
  waterMl: number;
  targetWaterMl: number;
  rawSteps: number;
  dailyStepGoal?: number;
  workoutMinutes: number;
}

export interface DailyGoalHealthSummary {
  status: MascotGoalStatus;
  metCount: number;
  totalCount: number;
  pillLabelFr: string;
  reasonFr: string;
}

/**
 * Évalue si les objectifs du jour (énergie, protéines, hydratation, mouvement)
 * sont globalement au vert ou encore incomplets/à ajuster (signal lumineux mascotte).
 */
export function computeDailyGoalHealthStatus(
  input: DailyGoalHealthInput
): DailyGoalHealthSummary {
  const targetKcal = Math.max(1200, Number(input.targetIntakeKcal) || 2000);
  const targetProt = Math.max(40, Number(input.targetProteinG) || 90);
  const targetWater = Math.max(1200, Number(input.targetWaterMl) || 2000);
  const stepGoal = Math.max(2000, Number(input.dailyStepGoal) || 8000);

  const kcalOk =
    input.intakeKcal >= Math.max(650, targetKcal * 0.55) &&
    input.intakeKcal <= targetKcal * 1.15;
  const proteinOk = input.proteinG >= targetProt * 0.75;
  const waterOk = input.waterMl >= targetWater * 0.75;
  const movementOk =
    input.rawSteps >= stepGoal * 0.7 || input.workoutMinutes >= 20;

  const missing: string[] = [];
  if (!kcalOk) {
    missing.push(
      input.intakeKcal > targetKcal * 1.15 ? "apport énergétique" : "repas du jour"
    );
  }
  if (!proteinOk) missing.push("protéines");
  if (!waterOk) missing.push("hydratation");
  if (!movementOk) missing.push("mouvement");

  const totalCount = 4;
  const metCount = totalCount - missing.length;
  const status: MascotGoalStatus = metCount >= 3 ? "on_track" : "attention";

  return {
    status,
    metCount,
    totalCount,
    pillLabelFr: status === "on_track" ? "Objectifs au vert" : "Objectifs en cours",
    reasonFr:
      status === "on_track"
        ? `${metCount}/4 repères du jour atteints — voyant FW au vert.`
        : `${metCount}/4 repères validés — à compléter : ${missing.slice(0, 2).join(" & ")}.`,
  };
}
