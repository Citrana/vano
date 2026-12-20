"use client"

import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { sameLook, shownLook, withoutPromo, withPublishedBar } from "../../../../convex/lib/looks/clean"
import { lookProblems, type LookProblem } from "../../../../convex/lib/looks/contrast"
import { FREE_LOOK, presetLook } from "../../../../convex/lib/looks/presets"
import { DEFAULT_PROFILE } from "../../../../convex/lib/looks/profile"
import { mapBannerImage, resolveColors, resolveLook, type ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { LookOverrides, PresetId, StoredLook } from "../../../../convex/lib/looks/validators"
import { withTemplate, type TemplateId } from "../../../../convex/lib/templates/registry"

export type MineLook = FunctionReturnType<typeof api.shopLooks.mine>

/** "dirty": edited, waiting for the autosave; "error": the last save failed. */
export type SaveState = "idle" | "dirty" | "saving" | "saved" | "error"

const AUTOSAVE_MS = 800

/**
 * The parts a preset never replaces: event banner, profile photo,
 * sections, announcement bar, and a template's slides, hero cards, promo
 * banners, highlights and spotlight.
 */
function ownParts(look: StoredLook): LookOverrides {
  const { promo, profile, sections, announcement, slides, highlights, spotlight, heroCards, promoBanners } = look.overrides
  return {
    ...(promo ? { promo } : {}),
    ...(profile ? { profile } : {}),
    ...(sections ? { sections } : {}),
    ...(announcement ? { announcement } : {}),
    ...(slides ? { slides } : {}),
    ...(highlights ? { highlights } : {}),
    ...(spotlight ? { spotlight } : {}),
    ...(heroCards ? { heroCards } : {}),
    ...(promoBanners ? { promoBanners } : {}),
  }
}

/** The look's template, kept by presets and resets (CLAUDE.md "Shop templates"). */
const templatePart = (look: StoredLook) => (look.template ? { template: look.template } : {})

/**
 * The "Shop look" editor state (CLAUDE.md "Shop looks"). The draft lives
 * here, so the preview updates instantly; every change is autosaved
 * (debounced, one save at a time, the latest wins) with `saveDraft`.
 * `flush` waits for pending edits before publishing.
 */
export function useLookEditor(mine: MineLook) {
  const saveDraft = useMutation(api.shopLooks.saveDraft)
  const publishMutation = useMutation(api.shopLooks.publish)
  const discardMutation = useMutation(api.shopLooks.discardDraft)

  const [draft, setDraft] = useState<StoredLook>(mine.editing)
  // The live template can change under the editor (a request approved or undone): start again from the server's.
  const [seenLive, setSeenLive] = useState(mine.templateSwitch.live)
  if (seenLive !== mine.templateSwitch.live) {
    setSeenLive(mine.templateSwitch.live)
    setDraft(mine.editing)
  }
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const [saveError, setSaveError] = useState<unknown>(null)
  /** Blob URLs for photos uploaded in this session (until the server URL arrives). */
  const [localUrls, setLocalUrls] = useState<Record<string, string>>({})

  const pending = useRef<StoredLook | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const chain = useRef<Promise<void>>(Promise.resolve())

  const runSave = useCallback(async () => {
    const look = pending.current
    if (!look) return
    pending.current = null
    setSaveState("saving")
    try {
      await saveDraft({ look })
      if (!pending.current) setSaveState("saved")
      setSaveError(null)
    } catch (error) {
      // Keep the newest unsaved edit for the retry.
      pending.current ??= look
      setSaveState("error")
      setSaveError(error)
    }
  }, [saveDraft])

  const enqueue = useCallback(() => {
    chain.current = chain.current.then(runSave)
    return chain.current
  }, [runSave])

  /** Saves pending edits now; resolves true when nothing is left unsaved. */
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    await enqueue()
    return pending.current === null
  }, [enqueue])

  const update = useCallback(
    (next: StoredLook | ((current: StoredLook) => StoredLook)) => {
      setDraft((current) => {
        const value = typeof next === "function" ? next(current) : next
        pending.current = value
        return value
      })
      setSaveState("dirty")
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void enqueue(), AUTOSAVE_MS)
    },
    [enqueue],
  )

  // Save what's left when leaving the page; warn on a hard unload.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pending.current) event.preventDefault()
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      window.clearTimeout(timer.current)
      if (pending.current) void enqueue()
    }
  }, [enqueue])

  const setOverride = useCallback(
    <K extends keyof LookOverrides>(key: K, value: LookOverrides[K] | undefined) =>
      update((current) => ({ ...current, overrides: { ...current.overrides, [key]: value } })),
    [update],
  )

  /**
   * One tap: the preset's colours, buttons and banner. A seller's own
   * photo, their event & promo banner and their profile photo are kept.
   */
  const applyPreset = useCallback(
    (preset: PresetId) =>
      update((current) => {
        const { banner } = current.overrides
        return {
          v: 1,
          preset,
          ...templatePart(current),
          overrides: { ...(banner?.kind === "photo" ? { banner } : {}), ...ownParts(current) },
        }
      }),
    [update],
  )

  /**
   * Back to the preset's look; the event & promo banner, the profile
   * photo, the sections and the announcement bar are their own things and stay.
   */
  const resetToPreset = useCallback(
    () => update((current) => ({ ...presetLook(current.preset), ...templatePart(current), overrides: ownParts(current) })),
    [update],
  )

  /** A contrast check's one-tap fix: the accent, the background, the profile border or the Promo bar's text colour. */
  const applyFix = useCallback(
    (fix: NonNullable<LookProblem["fix"]>) =>
      update((current) => {
        if (fix.field === "profileBorder") {
          const profile = current.overrides.profile ?? DEFAULT_PROFILE
          return { ...current, overrides: { ...current.overrides, profile: { ...profile, borderColor: { kind: "custom", hex: fix.value } } } }
        }
        // The Promo bar's colours are fixed on the Sales page.
        if (fix.field === "announcementText") return current
        const colors = resolveColors(current)
        const base = current.overrides.colors ?? { accent: colors.primary, background: colors.background }
        return { ...current, overrides: { ...current.overrides, colors: { ...base, [fix.field]: fix.value } } }
      }),
    [update],
  )

  const publish = useCallback(async () => {
    if (!(await flush())) return false
    await publishMutation({})
    setSaveState("idle")
    return true
  }, [flush, publishMutation])

  const discard = useCallback(async () => {
    window.clearTimeout(timer.current)
    pending.current = null
    await chain.current
    await discardMutation({})
    setDraft(mine.published ?? FREE_LOOK)
    setSaveState("idle")
    setSaveError(null)
  }, [discardMutation, mine.published])

  /** Switches the draft to another template; nothing saved is lost (`withTemplate`). */
  const switchTemplate = useCallback((id: TemplateId) => update((current) => withTemplate(current, id)), [update])

  const addLocalUrl = useCallback((id: string, url: string) => setLocalUrls((urls) => ({ ...urls, [id]: url })), [])

  const urls = useMemo(() => ({ ...mine.bannerUrls, ...localUrls }), [mine.bannerUrls, localUrls])
  const withUrls = useCallback(
    (look: StoredLook): ResolvedLook<string> => mapBannerImage(resolveLook(look), (id) => urls[id] ?? null),
    [urls],
  )
  const photoUrl = useCallback((id: string) => urls[id] ?? null, [urls])
  /** Any look as the previews draw it (saved Promo bar, photo URLs; the event banner with `event`): the template switch preview. */
  const previewOf = useCallback(
    (look: StoredLook, { event = false }: { event?: boolean } = {}) => {
      const withBar = withPublishedBar(look, mine.published)
      // `event`: the event banner, like the main preview's "Banner: Event".
      return withUrls(event ? withBar : withoutPromo(withBar))
    },
    [withUrls, mine.published],
  )
  /** The draft with the saved Promo bar (it's edited on the Sales page, never here). */
  const withBar = useMemo(() => withPublishedBar(draft, mine.published), [draft, mine.published])
  /** The draft with its normal banner (what shows when no promo is live). */
  const resolved = useMemo(() => withUrls(withoutPromo(withBar)), [withUrls, withBar])
  /** The draft with its event & promo banner, if any. */
  const full = useMemo(() => withUrls(withBar), [withUrls, withBar])
  // The Promo bar's own fix is applied on the Sales page, not here.
  const problems = useMemo(
    () => lookProblems(full).map((p) => (p.fix?.field === "announcementText" ? { ...p, fix: null } : p)),
    [full],
  )
  // The same rule as the public pages (`visibleLook`).
  const live = useMemo(
    () =>
      shownLook(mine.published, {
        entitled: mine.entitled,
        promoShown: mine.promoLive && mine.promoEntitled,
        decorationShown: mine.decorationLive,
        sectionsEntitled: mine.sectionsEntitled,
        announcementShown: mine.announcementLive && mine.announcementEntitled,
        templateEntitled: mine.templatesEntitled,
      }),
    [
      mine.entitled,
      mine.published,
      mine.promoLive,
      mine.promoEntitled,
      mine.decorationLive,
      mine.sectionsEntitled,
      mine.announcementLive,
      mine.announcementEntitled,
      mine.templatesEntitled,
    ],
  )
  const unpublished = !sameLook(withBar, mine.published ?? FREE_LOOK)

  return {
    draft,
    resolved,
    full,
    problems,
    /** What visitors see right now. */
    liveResolved: useMemo(() => withUrls(live), [withUrls, live]),
    unpublished,
    saveState,
    saveError,
    urls,
    update,
    setOverride,
    applyPreset,
    resetToPreset,
    applyFix,
    switchTemplate,
    previewOf,
    /** A saved or just-uploaded photo's URL. */
    photoUrl,
    flush,
    publish,
    discard,
    addLocalUrl,
  }
}

export type LookEditorState = ReturnType<typeof useLookEditor>
