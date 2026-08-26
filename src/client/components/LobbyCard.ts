import { html, TemplateResult } from "lit";
import { GameMapType } from "../../core/game/Game";
import { PublicGameInfo } from "../../core/Schemas";
import { terrainMapFileLoader } from "../TerrainMapFileLoader";
import { getMapName, getModifierLabels } from "../Utils";

/**
 * The map-image lobby card used on the homepage and in the detailed lobby
 * browser: map art behind modifier pills, a countdown pill, the player count
 * and a bottom bar naming the map and mode.
 */

/**
 * Aspect ratios keyed by map, loaded lazily from each map's manifest. Shared
 * so the second component to render a map doesn't refetch it.
 */
class MapAspectRatioCache {
  private ratios = new Map<GameMapType, number>();
  private pending = new Set<GameMapType>();

  get(mapType: GameMapType | undefined): number | undefined {
    return mapType === undefined ? undefined : this.ratios.get(mapType);
  }

  /**
   * Fetch the ratio for `mapType` if it isn't known yet, calling `onLoaded`
   * once it lands so the caller can re-render. Safe to call every render.
   */
  ensure(mapType: GameMapType | undefined, onLoaded: () => void): void {
    if (mapType === undefined) return;
    if (this.ratios.has(mapType) || this.pending.has(mapType)) return;
    this.pending.add(mapType);
    terrainMapFileLoader
      .getMapData(mapType)
      .manifest()
      .then((manifest: any) => {
        if (manifest?.map?.width && manifest?.map?.height) {
          this.ratios.set(mapType, manifest.map.width / manifest.map.height);
          onLoaded();
        }
      })
      .catch((e) => console.error(`Failed to load manifest for ${mapType}`, e))
      .finally(() => this.pending.delete(mapType));
  }
}

export const mapAspectRatios = new MapAspectRatioCache();

export interface LobbyCardOptions {
  lobby: PublicGameInfo;
  /** Bottom-bar subtitle: the game mode, e.g. "FFA" or "5 teams of 20". */
  subtitle: string | TemplateResult;
  /** Right-hand pill: countdown, "Starting…", or a status word. */
  timeDisplay: string;
  timeDisplayUppercase?: boolean;
  onClick: () => void;
  disabled?: boolean;
  /**
   * Gated, not disabled: dims and reports `aria-disabled` but stays clickable,
   * so onClick can refuse and nudge the update bar. `disabled` would swallow
   * the click and just look broken.
   */
  blocked?: boolean;
  /** Card height; defaults to the homepage's fill-the-grid-cell sizing. */
  heightClass?: string;
}

export function lobbyCard({
  lobby,
  subtitle,
  timeDisplay,
  timeDisplayUppercase = false,
  onClick,
  disabled = false,
  blocked = false,
  heightClass = "h-44 sm:h-full",
}: LobbyCardOptions): TemplateResult {
  const mapType = lobby.gameConfig!.gameMap as GameMapType;
  const mapImageSrc = terrainMapFileLoader.getMapData(mapType).webpPath;
  const aspectRatio = mapAspectRatios.get(mapType);
  // Use object-contain for extreme aspect ratios (e.g. Amazon River ~20:1) so
  // the full map is visible instead of being cropped by object-cover.
  const useContain =
    aspectRatio !== undefined && (aspectRatio > 4 || aspectRatio < 0.25);
  const mapName = getMapName(lobby.gameConfig?.gameMap);
  // A featured lobby names itself; the map drops to the subtitle line so
  // nothing is lost. Lit interpolates it as text, never markup.
  const featuredLabel = lobby.featured ? lobby.label : undefined;
  const title = featuredLabel ?? mapName;
  const subtitleLine = featuredLabel
    ? [mapName, subtitle].filter(Boolean).join(" · ")
    : subtitle;

  // Hosted lobbies don't always advertise a cap; showing "3/" reads as a
  // missing number, so drop the separator when there's nothing to divide by.
  const capacity = lobby.gameConfig?.maxPlayers;
  const playerCount =
    capacity === undefined
      ? String(lobby.numClients)
      : `${lobby.numClients}/${capacity}`;

  const modifierLabels = getModifierLabels(
    lobby.gameConfig?.publicGameModifiers,
    lobby.gameConfig?.doomsdayClock?.speed,
  );
  // Longest first: the stack is clipped from the bottom on a short card, so the
  // labels that say the most survive, and the column tapers rather than jags.
  if (modifierLabels.length > 1) {
    modifierLabels.sort((a, b) => b.length - a.length);
  }
  // One rounded, clipping box with flat layers inside: a second radius would
  // disagree with the first at the corners, drawing a bright rim. The whole card
  // is one button, so its accessible name has to carry what the layers say --
  // including the countdown, which is the most time-sensitive part of it.
  const label = [
    title,
    subtitleLine,
    ...modifierLabels,
    playerCount,
    timeDisplay,
  ]
    .filter(Boolean)
    .join(", ");

  return html`
    <div
      class="group relative w-full ${heightClass} overflow-hidden rounded-2xl border-[3px] border-transparent bg-clip-padding hover:border-malibu-blue transition-colors duration-200 bg-surface text-white uppercase ${disabled
        ? "opacity-50 cursor-not-allowed pointer-events-none"
        : blocked
          ? "opacity-50 cursor-not-allowed"
          : ""}"
    >
      <!-- Map -->
      ${mapImageSrc
        ? html`<img
            src="${mapImageSrc}"
            alt=""
            draggable="false"
            class="absolute inset-0 w-full h-full transition-transform duration-200 ${useContain
              ? "object-contain group-hover:scale-105"
              : "object-cover object-center scale-[1.05] group-hover:scale-[1.12]"} [image-rendering:auto]"
          />`
        : null}

      <!-- Modifiers and countdown -->
      <div
        class="absolute inset-x-2 top-2 bottom-16 flex items-start justify-between gap-2 pointer-events-none"
      >
        <!-- Clipped to the space above the name bar: a lobby with more
             modifiers than a short card can show loses the overflow rather
             than printing it over its own title. -->
        <div
          class="flex flex-1 flex-col items-start gap-1 mt-[2px] min-w-0 h-full overflow-hidden"
        >
          ${modifierLabels.map(
            (modifier) =>
              html`<span
                class="max-w-full shrink-0 truncate px-2 py-1 rounded text-xs font-bold uppercase tracking-widest whitespace-nowrap bg-malibu-blue text-white shadow-[var(--shadow-malibu-blue-pill)]"
                >${modifier}</span
              >`,
          )}
        </div>
        ${timeDisplay === ""
          ? null
          : html`<span
              class="shrink-0 text-xs font-bold tracking-widest ${timeDisplayUppercase
                ? "uppercase"
                : "normal-case"} bg-malibu-blue text-white px-2 py-1 rounded"
              >${timeDisplay}</span
            >`}
      </div>

      <!-- Player count, sitting just above the bar -->
      <span
        class="absolute right-2 bottom-14 mb-1 flex items-center gap-1 text-xs font-bold tracking-widest bg-black/80 px-2 py-0.5 rounded pointer-events-none"
      >
        ${playerCount}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-4 w-4 inline-block"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z"
          ></path>
        </svg>
      </span>

      <!-- Name and mode -->
      <div
        class="absolute inset-x-0 bottom-0 h-14 flex flex-col justify-center px-3 bg-black/70 pointer-events-none"
      >
        ${title
          ? html`<p
              class="text-sm sm:text-base font-bold uppercase tracking-wider text-left leading-tight truncate"
            >
              ${title}
            </p>`
          : ""}
        <h3
          class="text-xs text-white/70 uppercase tracking-wider text-left truncate"
        >
          ${subtitleLine}
        </h3>
      </div>

      <!-- The card is its own click target, over the flat layers. The focus
           ring is inset: an outline would be drawn at the container's edge,
           where the rounded clip cuts it off. -->
      <button
        @click=${onClick}
        ?disabled=${disabled}
        aria-disabled=${blocked}
        aria-label=${label}
        class="absolute inset-0 w-full h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-malibu-blue"
      ></button>
    </div>
  `;
}
