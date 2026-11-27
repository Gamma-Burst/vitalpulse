export interface ScrollableContainerLike {
  scrollTop: number;
  scrollTo?: (options?: ScrollToOptions) => void;
}

const EDITABLE_TAGS = new Set(["INPUT", "SELECT", "TEXTAREA"]);

/**
 * Retire le focus du champ actif (input, select, textarea) afin de refermer
 * proprement le clavier tactile iOS/Android avant une transition ou un scroll.
 */
export function blurActiveEditableElement(): void {
  if (typeof document === "undefined") return;
  const active = document.activeElement as {
    tagName?: string;
    blur?: () => void;
  } | null;
  if (
    active &&
    typeof active.blur === "function" &&
    EDITABLE_TAGS.has((active.tagName || "").toUpperCase())
  ) {
    active.blur();
  }
}

/**
 * Lit la position de défilement verticale courante sans erreur côté serveur.
 */
export function getViewportScrollY(): number {
  if (typeof window === "undefined") return 0;
  if (typeof window.scrollY === "number" && Number.isFinite(window.scrollY)) {
    return Math.max(0, Math.round(window.scrollY));
  }
  if (typeof document !== "undefined") {
    const fallback =
      document.documentElement?.scrollTop ?? document.body?.scrollTop ?? 0;
    return Number.isFinite(fallback) ? Math.max(0, Math.round(fallback)) : 0;
  }
  return 0;
}

/**
 * Restaure une position de défilement verticale (avec second passage rAF après rendu)
 * ou remonte en haut si top <= 0.
 */
export function scrollViewportToPosition(
  top: number,
  options?: {
    container?: ScrollableContainerLike | null;
    smooth?: boolean;
  }
): void {
  if (typeof window === "undefined") return;
  const safeTop = Number.isFinite(top) ? Math.max(0, Math.round(top)) : 0;

  if (options?.smooth) {
    options.container?.scrollTo?.({ top: safeTop, left: 0, behavior: "smooth" });
    window.scrollTo?.({ top: safeTop, left: 0, behavior: "smooth" });
    return;
  }

  const applyInstant = () => {
    if (options?.container) {
      options.container.scrollTop = safeTop;
      options.container.scrollTo?.({ top: safeTop, left: 0, behavior: "auto" });
    }
    window.scrollTo?.({ top: safeTop, left: 0, behavior: "auto" });
    if (typeof document !== "undefined") {
      if (document.documentElement) {
        document.documentElement.scrollTop = safeTop;
      }
      if (document.body) {
        document.body.scrollTop = safeTop;
      }
    }
  };

  applyInstant();
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => applyInstant());
  }
}

/**
 * Remonte en haut de la page (et/ou d'un conteneur scrollable interne tel que
 * la modale d'onboarding) sans erreur côté serveur.
 */
export function scrollViewportToTop(options?: {
  container?: ScrollableContainerLike | null;
  smooth?: boolean;
}): void {
  scrollViewportToPosition(0, options);
}
