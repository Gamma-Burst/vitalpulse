export type Sex = "male" | "female";

export type ActivityProfile = "sedentary" | "lightly_active" | "active" | "very_active";

export type AthleticLevel = "beginner" | "recreational" | "intermediate" | "athlete";

export type SportDisciplineId =
  | "muay_thai"
  | "boxing_english"
  | "kickboxing_k1"
  | "mma"
  | "bjj_grappling"
  | "judo"
  | "karate_taekwondo"
  | "wrestling"
  | "combat_boxing"
  | "football_team"
  | "basketball"
  | "handball"
  | "volleyball"
  | "rugby"
  | "tennis"
  | "racket_padel"
  | "badminton_squash"
  | "gym_hypertrophy"
  | "calisthenics"
  | "crossfit_hiit"
  | "climbing"
  | "running_trail"
  | "cycling"
  | "swimming"
  | "triathlon"
  | "athletics_sprint"
  | "rowing"
  | "walking_hiking"
  | "dance_fitness"
  | "gymnastics"
  | "ski_snowboard"
  | "yoga_pilates";

export type PrimaryGoal =
  | "fat_loss"
  | "rebalancing"
  | "recomposition"
  | "maintenance"
  | "muscle_gain"
  | "athletic_performance";

export type SpecialMode =
  | "standard"
  | "rebalancing"
  | "ketogenic"
  | "high_protein_athlete"
  | "glp1_muscle_guard"
  | "glycemic_shield"
  | "cardio_low_sodium";

export type FastingProtocolId =
  | "none"
  | "12_12"
  | "14_10"
  | "16_8"
  | "18_6"
  | "20_4"
  | "omad_23_1"
  | "5_2"
  | "custom";

export type FastingPhaseId =
  | "digestion"
  | "glycemic_calm"
  | "metabolic_switch"
  | "lipolysis"
  | "ketosis_light"
  | "autophagy_zone";

export interface CompletedFastRecord {
  id: string;
  protocolId: FastingProtocolId;
  startIso: string;
  endIso: string;
  durationHours: number;
  targetHours: number;
}

export interface FastingDayOverride {
  dateKey: string; // YYYY-MM-DD local (expire automatiquement à minuit)
  mode: "day_off" | "protocol";
  protocolId?: FastingProtocolId;
}

export interface FastingConfig {
  protocolId: FastingProtocolId;
  fastHours: number;
  eatHours: number;
  eatingWindowStartHm?: string; // ex. "19:00" pour OMAD, "12:00" pour 16:8
  dailyScheduleEnabled?: boolean;
  notificationsEnabled?: boolean;
  eatingWindowStartIso?: string | null;
  lastNotifiedTransitionKey?: string | null;
  activeStartIso: string | null;
  plannedStartIso: string | null;
  history: CompletedFastRecord[];
  safetyAck?: boolean;
  dayOverride?: FastingDayOverride | null;
}

export type DashboardWidgetId =
  | "health_connect"
  | "fasting"
  | "hydration"
  | "steps_watch"
  | "weight_ema"
  | "barcode_meals"
  | "body_blood"
  | "micronutrients"
  | "weekly_bank"
  | "mindset_coach";

export type WearableEcosystem =
  | "none"
  | "samsung_health"
  | "apple_watch"
  | "garmin"
  | "fitbit_pixel"
  | "xiaomi_zepp"
  | "huawei_honor"
  | "polar_suunto_coros"
  | "withings_rings"
  | "ble_hr"
  | "other_universal";

export interface WearableSyncState {
  ecosystem: WearableEcosystem;
  deviceName?: string;
  lastSyncAt?: string;
  lastHeartRateBpm?: number;
  syncedStepsToday?: number;
  syncedActiveKcalToday?: number;
  syncedExerciseMinutesToday?: number;
  syncedDistanceKmToday?: number;
  syncedWeightKgToday?: number;
  healthConnectLinked?: boolean;
}

export interface QuietHours {
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface CoachPushPreferences {
  enabled: boolean;
  hydration: boolean;
  steps: boolean;
  mealsProtein: boolean;
  streak: boolean;
}

export interface UserProfile {
  name: string;
  age: number;
  birthDate?: string; // ISO YYYY-MM-DD — calcule l'âge automatiquement
  sex: Sex;
  pregnant?: boolean;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  waistCm?: number;
  activityProfile: ActivityProfile;
  athleticLevel?: AthleticLevel;
  favoriteSports?: SportDisciplineId[];
  trainingSessionsPerWeek?: number;
  trainingSessionsPerDay?: number;
  trainingAvgMinutes?: number;
  city?: string;
  primaryGoal: PrimaryGoal;
  weeklyPaceKg: number; // e.g. -0.4 kg/week
  dailyStepGoal: number;
  dailyWaterGoalMl?: number; // Objectif boisson quotidien personnalisé (mL/j)
  dailyCalorieGoalOverride?: number; // Cible calorique personnalisée optionnelle (kcal/j)
  specialMode: SpecialMode;
  quietHours: QuietHours;
  coachPushPrefs?: CoachPushPreferences;
  isDemoProfile?: boolean;
  onboardingCompleted?: boolean;
  preferredFasting?: FastingProtocolId;
  homePriority?: "weight" | "nutrition" | "activity";
}

export interface MacroTotals {
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  satFatG: number;
  sodiumMg: number;
}

export interface MicroTotals {
  ironMg: number;
  magnesiumMg: number;
  calciumMg: number;
  potassiumMg: number;
  vitCMg: number;
  vitDUg: number;
}

export interface MealFoodItem {
  name: string;
  grams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sodiumMg: number;
  ciqualMatch?: string;
}

export type OilLevel = "none" | "light_1tbsp" | "rich_restaurant";
export type MealType = "breakfast" | "lunch" | "snack" | "dinner";

export interface SmartClarifier {
  oilLevel: OilLevel;
  appliedOilDeltaKcal: number;
  questionFr: string;
}

export interface AnalysisRevision {
  revisionId: string;
  createdAt: string;
  userNotes: string;
  plateDiameterCm: number;
  portionEatenPct: number;
  oilLevel: OilLevel;
  caloriesCentral: number;
  caloriesMin: number;
  caloriesMax: number;
  macros: MacroTotals;
  summaryFr: string;
}

export interface MealEntry {
  id: string;
  createdAt: string;
  dateKey: string; // YYYY-MM-DD
  mealType: MealType;
  photoDataUrl?: string;
  userNotes: string;
  plateDiameterCm: number;
  portionEatenPct: number; // 25..150
  dishTitle: string;
  summaryFr: string;
  confidence: number; // 0..1
  analysisProvider:
    | "gemini-vision"
    | "gemini-text"
    | "openai-vision"
    | "openai-text"
    | "ciqual-deterministic";
  caloriesCentral: number;
  caloriesMin: number;
  caloriesMax: number;
  macros: MacroTotals;
  micronutrients: MicroTotals;
  novaGroup: 1 | 2 | 3 | 4;
  glycemicLoad: number;
  satietyScore: number; // 0..100
  healthScore: number; // 0..100
  items: MealFoodItem[];
  smartClarifier: SmartClarifier;
  clinicalSources: string[];
  revisions: AnalysisRevision[];
}

export interface FridgeIngredient {
  name: string;
  quantityLabel: string;
  urgency: "use_soon" | "fresh" | "pantry";
  category: string;
}

export interface RecipeStep {
  stepNumber: number;
  instruction: string;
  timerSeconds?: number;
  tip?: string;
}

export interface StepByStepRecipe {
  id: string;
  title: string;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  caloriesPerServing: number;
  macros: MacroTotals;
  novaGroup: 1 | 2 | 3 | 4;
  glycemicLoad: number;
  whyItFitsToday: string;
  ingredients: string[];
  steps: RecipeStep[];
  clinicalNote: string;
}

export interface FridgeScanSession {
  id: string;
  createdAt: string;
  photoDataUrl?: string;
  userNotes: string;
  detectedIngredients: FridgeIngredient[];
  recipes: StepByStepRecipe[];
  provider: "gemini-vision" | "openai-vision" | "ciqual-deterministic";
}

export type StepSource = "health_connect" | "web_motion_sensor" | "manual";

export interface DailyStepLog {
  dateKey: string;
  steps: number;
  source: StepSource;
  updatedAt: string;
}

export type ExerciseCategory =
  | "sos_2min"
  | "vilpa"
  | "home_cardio_no_jump"
  | "strength_tone"
  | "desk_mobility"
  | "digestive_walk"
  | "gym_hypertrophy"
  | "endurance_cardio"
  | "team_racket_combat";

export interface ExerciseDefinition {
  id: string;
  title: string;
  category: ExerciseCategory;
  sportTag?: SportDisciplineId;
  met: number;
  defaultMinutes: number;
  stepsPerMinuteOverlap: number;
  equipment: string;
  difficulty: "Très facile" | "Modéré" | "Tonique" | "Intense";
  targetMuscles: string;
  instructions: string[];
  antiDemotivationTip: string;
  scienceCitation: string;
}

export interface WorkoutSession {
  id: string;
  dateKey: string;
  exerciseId: string;
  title: string;
  category: ExerciseCategory;
  durationMinutes: number;
  met: number;
  netCaloriesBurned: number;
  estimatedStepsOverlap: number;
  rpe: number; // 1..10
  startedAt: string;
  setsCount?: number;
  repsPerSet?: number;
  loadKg?: number;
  intensityLabel?: "Modérée" | "Soutenue" | "Compétition";
}

export interface WeightEntry {
  id: string;
  dateKey: string;
  timestamp: string;
  weightKg: number;
  waistCm?: number;
  note?: string;
}

export interface WaterLog {
  dateKey: string;
  milliliters: number;
}

export type ChallengeMetric =
  | "steps"
  | "protein"
  | "fiber"
  | "water"
  | "workout_minutes"
  | "workouts_week"
  | "fasting_hours"
  | "calories_target"
  | "weight_target"
  | "waist_target"
  | "no_nova4"
  | "custom";

export interface CustomChallenge {
  id: string;
  title: string;
  description: string;
  metric: ChallengeMetric;
  targetValue: number;
  unit: string;
  durationDays: number;
  reminderTime: string; // HH:mm
  active: boolean;
  completedDates: string[];
  createdAt: string;
  direction?: "at_least" | "at_most";
  startValue?: number;
  personalWhy?: string;
  celebrateNotifications?: boolean;
  notifiedKeys?: string[];
}

export interface AnthropometricReport {
  bmi: number;
  bmiCategoryFr: string;
  wthr: number | null;
  wthrStatusFr: string | null;
  bri: number | null;
  briCategoryFr: string | null;
  rfmPct: number;
  rfmMethodLabel: string;
  athleticCoherenceNote: string | null;
  bmrKcal: number;
  bmrHenryKcal?: number;
  estimatedMaintenanceKcal: number;
  autoTargetIntakeKcal: number;
  targetIntakeKcal: number;
  clinicalFloorKcal: number;
  safetyFloorApplied: boolean;
  minorSafetyLock: boolean;
  autoWaterMl: number;
  perMealProteinBolusG: number;
  workoutRefuelEligible: boolean;
  targets: {
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    waterMl: number;
    sodiumMaxMg: number;
  };
  sources: string[];
}

export interface DailyEnergyBalance {
  dateKey: string;
  intakeKcal: number;
  intakeMinKcal: number;
  intakeMaxKcal: number;
  macros: MacroTotals;
  micronutrients: MicroTotals;
  avgNovaGroup: number;
  totalGlycemicLoad: number;
  bmrKcal: number;
  nonAmbulatoryNeatKcal: number;
  rawSteps: number;
  overlapStepsDeducted: number;
  effectiveNeatSteps: number;
  stepDistanceKm: number;
  netStepsKcal: number;
  workoutMinutes: number;
  netWorkoutsKcal: number;
  sportRefuelKcal: number;
  tefKcal: number;
  totalExpenditureKcal: number;
  netBalanceKcal: number; // intake - expenditure (< 0 = deficit)
  balanceVsBmrKcal?: number; // intake - bmr (< 0 = sous le métabolisme de base)
  activityAboveBmrKcal?: number; // NEAT + pas + sport + TEF
  bmrSharePct?: number; // part du métabolisme de base dans la dépense totale (%)
  targetIntakeKcal: number;
  remainingToTargetKcal: number;
  statusFr: string;
  waterMl: number;
  mealsCount: number;
}

export interface WeightTrendPoint {
  dateKey: string;
  rawWeightKg: number;
  emaWeightKg: number;
  deltaFromStartKg: number;
}

export interface ScaleDecoderInsight {
  triggered: boolean;
  headlineFr: string;
  explanationFr: string;
  likelyCause: "sodium_water" | "glycogen_water" | "steady_fat_loss" | "surplus_trend";
  deltaKg: number;
}

export interface MedicalEvidenceCard {
  id: string;
  topic: string;
  title: string;
  source: string;
  year: string;
  evidenceLevel: string;
  pmid?: string;
  url: string;
  summaryFr: string;
  actionableTip: string;
}

export interface BodyMeasurementEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  createdAt: string;
  weightKg?: number;
  neckCm?: number;
  shouldersCm?: number;
  chestCm?: number;
  waistCm?: number;
  hipsCm?: number;
  armCm?: number;
  thighCm?: number;
  calfCm?: number;
  note?: string;
}

export interface BodyCompositionSummary {
  navyBodyFatPct: number | null;
  rfmPct: number;
  bodyFatRangeMinPct: number;
  bodyFatRangeMaxPct: number;
  fatMassKg: number;
  leanMassKg: number;
  ffmi: number;
  whr: number | null;
  whrStatusFr: string | null;
  wthr: number | null;
  totalCmLostFromStart: number;
  recompositionDetected: boolean;
  recompositionBannerFr: string | null;
}

export type BloodBiomarkerKey =
  | "fastingGlucose"
  | "hba1c"
  | "fastingInsulin"
  | "totalCholesterol"
  | "hdlCholesterol"
  | "ldlCholesterol"
  | "triglycerides"
  | "apob"
  | "creatinine"
  | "alat"
  | "asat"
  | "ggt"
  | "platelets"
  | "ferritin"
  | "tsh"
  | "crpUs"
  | "vitD"
  | "vitB12"
  | "hemoglobin"
  | "uricAcid";

export interface BloodPanelContext {
  fasting: boolean;
  pregnant: boolean;
  labName?: string;
  notes?: string;
}

export interface BloodMarkerInput {
  key: BloodBiomarkerKey;
  rawValue: number;
  unit: string;
  labMin?: number;
  labMax?: number;
}

export type BloodMarkerStatus =
  | "optimal"
  | "normal"
  | "watch"
  | "high_priority"
  | "critical"
  | "uninterpretable_non_fasting";

export interface BloodMarkerEvaluation {
  key: BloodBiomarkerKey;
  labelFr: string;
  category: "glycemie" | "lipides" | "foie_rein" | "statut_global";
  canonicalValue: number;
  canonicalUnit: string;
  displayInput: string;
  refRangeLabel: string;
  optimalRangeLabel: string;
  status: BloodMarkerStatus;
  explanationFr: string;
  nutritionActionFr: string;
  exerciseActionFr: string;
  sourceRef: string;
}

export interface BloodDerivedMetric {
  id: "homa_ir" | "non_hdl" | "tg_hdl_ratio" | "egfr_ckdepi_2021" | "fib4";
  labelFr: string;
  value: number;
  unit: string;
  status: "optimal" | "normal" | "watch" | "high_priority";
  interpretationFr: string;
  sourceRef: string;
}

export interface BloodPanelAnalysis {
  overallScore: number;
  criticalFlags: string[];
  renalProteinGuardTriggered: boolean;
  summaryFr: string;
  evaluatedMarkers: BloodMarkerEvaluation[];
  derivedMetrics: BloodDerivedMetric[];
  priorityNutritionTips: string[];
  priorityExerciseTips: string[];
  doctorQuestions: string[];
  provider: "gemini-assisted" | "openai-assisted" | "clinical-deterministic";
}

export interface BloodPanelEntry {
  id: string;
  dateKey: string;
  createdAt: string;
  context: BloodPanelContext;
  markers: BloodMarkerInput[];
  analysis: BloodPanelAnalysis;
}

export type BodyPhotoAngle = "front" | "side" | "back";

export interface BodyPhotoMeta {
  id: string;
  dateKey: string;
  createdAt: string;
  angle: BodyPhotoAngle;
  weightKg?: number;
  waistCm?: number;
  bodyFatPct?: number;
  faceBlurred: boolean;
  note?: string;
}

export type SubscriptionTier =
  | "free"
  | "pro_trial"
  | "pro_monthly"
  | "pro_annual"
  | "founder_lifetime";

export interface SubscriptionState {
  tier: SubscriptionTier;
  source: "local_demo" | "google_play" | "web_followeight";
  trialEndsAtIso?: string | null;
  renewsAtIso?: string | null;
  dailyAiDateKey: string;
  fwAiMessagesUsedToday: number;
  visionScansUsedToday: number;
  totalFreeVisionScansUsed?: number;
  voiceAutofillsUsedToday?: number;
  totalFreeVoiceAutofillsUsed?: number;
  dailyWebSearchDateKey?: string;
  dailyWebSearchCount?: number;
  licenseToken?: string;
  customerEmail?: string;
  stripeCustomerId?: string;
}

export interface FwAiWebSource {
  title: string;
  url: string;
  domain: string;
}

export interface FwAiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  provider?: "gemini-fw-ai" | "openai-fw-ai" | "clinical-deterministic";
  quickActions?: string[];
  webSearchUsed?: boolean;
  sources?: FwAiWebSource[];
}

export type MuscleGroupId =
  | "chest"
  | "upper_back"
  | "lats"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "forearms"
  | "abs_core"
  | "obliques"
  | "lower_back"
  | "glutes"
  | "quads"
  | "hamstrings"
  | "calves"
  | "hip_flexors"
  | "neck_traps"
  | "cardio_heart";

export type CoachPropType =
  | "none"
  | "dumbbells"
  | "barbell"
  | "bench_dumbbells"
  | "pullup_bar"
  | "dip_bars"
  | "chair"
  | "wall"
  | "stairs"
  | "bike"
  | "rower"
  | "jump_rope"
  | "punching_bag"
  | "kettlebell"
  | "racket"
  | "soccer_ball"
  | "basketball"
  | "climbing_wall"
  | "yoga_mat"
  | "pool_water"
  | "backpack_poles";

export type CameraViewPreset = "three_quarter" | "side_profile" | "front" | "floor_low";

export type MedicationCategory = "medication" | "supplement";

export type MedicationSlot = "fasting" | "morning" | "noon" | "evening" | "bedtime";

export type MedicationFrequency = "daily" | "weekly";

export interface MedicationReminder {
  id: string;
  name: string;
  category: MedicationCategory;
  dosageNote?: string;
  frequency: MedicationFrequency;
  /** 0 = Dimanche, 1 = Lundi, ..., 6 = Samedi (utilisé si frequency === "weekly") */
  weeklyDayOfWeek?: number;
  slot: MedicationSlot;
  /** Format "HH:mm" */
  reminderTime: string;
  reminderEnabled: boolean;
  active: boolean;
  /** Clés "YYYY-MM-DD" des jours validés (max 90 conservés) */
  takenDates: string[];
  createdAt: string;
}

export type StreakDayVisualStatus =
  | "active"
  | "frozen"
  | "repaired"
  | "pending_today"
  | "missed";

export type StreakStatus =
  | "active_today"
  | "frozen_today"
  | "at_risk"
  | "broken_repairable"
  | "inactive";

export interface BrokenStreakSnapshot {
  previousStreak: number;
  brokenAtDateKey: string;
  missedDateKeys: string[];
}

export interface StreakState {
  gems: number;
  freezeInventory: number;
  frozenDates: string[];
  repairedDates: string[];
  manualCheckInDates: string[];
  rewardedDates: string[];
  claimedMilestoneDays: number[];
  bestStreak: number;
  lastAutoFreezeNoticeDateKey?: string | null;
  brokenStreakSnapshot?: BrokenStreakSnapshot | null;
  communityMemberId?: string;
  communityShared?: boolean;
  communityDisplayName?: string;
  communityAvatarEmoji?: string;
  communityMotto?: string;
  cheeredMemberKeys?: string[];
}

export interface CommunityStreakEntry {
  memberId: string;
  displayName: string;
  avatarEmoji: string;
  currentStreak: number;
  bestStreak: number;
  milestoneLabel: string;
  motto: string;
  cheersCount: number;
  sharedAt: string;
  updatedAt: string;
}


