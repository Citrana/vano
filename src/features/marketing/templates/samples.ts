import type { StaticImageData } from "next/image"
import { BRAND_NAME } from "../../../../convex/lib/brand"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Audience, Category, Condition } from "../../../../convex/lib/catalog"
import type { Currency } from "../../../../convex/lib/money"
import { resolveLook, type ResolvedLook } from "../../../../convex/lib/looks/resolve"
import type { StoredLook } from "../../../../convex/lib/looks/validators"
import { TEMPLATES, type TemplateId } from "../../../../convex/lib/templates/registry"
import type { PublicOffer } from "../../../../convex/lib/sales/offers"
import headphonesModel from "@/assets/images/photos/templates/aura/headphones-model.webp"
import smartSpeaker from "@/assets/images/photos/templates/aura/smart-speaker.webp"
import stylusPen from "@/assets/images/photos/templates/aura/stylus-pen.webp"
import tableLamp from "@/assets/images/photos/templates/aura/table-lamp.webp"
import whiteHeadphones from "@/assets/images/photos/templates/aura/white-headphones.webp"
import { DEMO_CURRENCY, DEMO_PRODUCTS, DEMO_SECTIONS, demoProduct, type DemoProductId } from "../demo/demo-shop"

/**
 * The sample shops behind the public template previews (`/templates/<id>`).
 * Static data: no Convex, no stats, no real shop, no phone number and no
 * social handle (they could belong to someone). English, like the template
 * texts. Classic and Metro use the demo shop's photos; Aura uses the
 * unbranded photos of its original template beside a few of ours.
 */

export type SampleProduct = {
  id: string
  name: string
  description: string
  category: Category
  /** Minor units (CLAUDE.md "Money"). */
  price: number
  sizes: string[]
  colors: string[]
  photos: string[]
  soldOut?: boolean
  featured?: boolean
  fewLeft?: boolean
  backInStock?: boolean
  isNew?: boolean
  condition?: Condition
  audience?: Audience
  /** A running sample sale, percent off. */
  salePercent?: number
}

export type SampleShop = {
  name: string
  description: string
  currency: Currency
  city: string
  country: string
  openingHours: string
  deliveryAreas: string
  categories: Category[]
  look: ResolvedLook<string>
  /** Newest first. */
  products: SampleProduct[]
  spotlight: string | null
  offers: PublicOffer[]
}

const photo = (image: StaticImageData) => image.src
/** Resolving only copies photo references through, so a sample look holds URLs where a shop's holds storage ids. */
const photoId = (image: StaticImageData) => image.src as Id<"_storage">

/** The demo products' English names. Written here: this file also runs in the browser, without the message files. */
const DEMO_TEXT: Record<DemoProductId, { name: string; description: string }> = {
  "slip-dress": { name: "Black slip dress", description: "Soft stretch fabric with thin straps. Easy to dress up or down." },
  "kente-shirt": { name: "Kente print shirt", description: "Bold woven-pattern shirt with a relaxed fit." },
  "printed-top": { name: "Printed off-shoulder top", description: "Lightweight printed top with an off-shoulder neckline." },
  "blue-heels": { name: "Blue block heels", description: "Comfortable block heels in a bright blue satin finish." },
  "wax-print-shirt": { name: "Wax print shirt", description: "Short-sleeve shirt in a colourful wax print." },
  "wide-brim-hat": { name: "Wide-brim black hat", description: "A statement hat that finishes any outfit." },
  "kente-crop-top": { name: "Kente crop top", description: "Vibrant kente-pattern top, great with denim." },
  "leather-boots": { name: "Leather boots", description: "Classic black leather boots with a low heel." },
  "white-sunglasses": { name: "White retro sunglasses", description: "Oversized frames with a retro feel." },
}

function demo(id: DemoProductId, extra: Partial<SampleProduct> = {}): SampleProduct {
  const product = demoProduct(id)!
  return { ...product, ...DEMO_TEXT[id], photos: product.photos.map(photo), ...extra }
}

const COMMON = {
  city: "Nairobi",
  country: "KE",
  openingHours: "Mon – Sat, 9:00 – 18:00",
  deliveryAreas: "Delivery around town",
}

const CLASSIC: SampleShop = {
  ...COMMON,
  name: "Amani Style",
  description: "Clothes, shoes and accessories for every day.",
  currency: "KES",
  categories: ["clothes", "shoes", "accessories"],
  look: resolveLook({ v: 1, preset: "blush", overrides: { sections: DEMO_SECTIONS } }),
  products: DEMO_PRODUCTS.map((p) => demo(p.id, p.id === "printed-top" || p.id === "blue-heels" ? { salePercent: 20 } : {})),
  spotlight: null,
  offers: [],
}

const metroLook: StoredLook = {
  v: 1,
  preset: "classic",
  template: "metro",
  overrides: {
    slides: [
      {
        imageId: photoId(demoProduct("kente-crop-top")!.photos[0]),
        focusX: 50,
        focusY: 30,
        tag: "New in",
        title: "Fresh prints for the season",
        subtitle: "Bright pieces, just arrived.",
        button: { target: { kind: "all" } },
      },
      {
        imageId: photoId(demoProduct("slip-dress")!.photos[0]),
        focusX: 50,
        focusY: 30,
        title: "Dress up, simply",
        button: { target: { kind: "category", category: "clothes" } },
      },
      {
        imageId: photoId(demoProduct("blue-heels")!.photos[0]),
        focusX: 50,
        focusY: 55,
        tag: "20% off",
        title: "Heels on offer",
        button: { target: { kind: "sale" } },
      },
    ],
    highlights: [
      { icon: "truck", title: "Delivery", text: "Around town" },
      { icon: "returns", title: "Exchanges", text: "Within 7 days" },
      { icon: "chat", title: "Order on WhatsApp", text: "Quick replies" },
    ],
    spotlight: { productId: "wide-brim-hat" as Id<"products">, title: "Spotlight" },
    sections: TEMPLATES.metro.defaultSections,
  },
}

const METRO: SampleShop = {
  ...COMMON,
  name: "Amani Style",
  description: "Clothes, shoes and accessories for every day.",
  currency: "KES",
  categories: ["clothes", "shoes", "accessories"],
  look: resolveLook(metroLook),
  products: [
    demo("slip-dress"),
    demo("printed-top", { salePercent: 20 }),
    demo("white-sunglasses"),
    demo("kente-shirt"),
    demo("blue-heels", { salePercent: 20 }),
    demo("wide-brim-hat"),
    demo("kente-crop-top"),
    demo("wax-print-shirt"),
    demo("leather-boots"),
  ],
  spotlight: "wide-brim-hat",
  offers: [{ name: "Weekend offer", percent: 20, coverUrl: photo(demoProduct("blue-heels")!.photos[0]), link: { kind: "sale" } }],
}

const AURA_TECH: SampleProduct[] = [
  {
    id: "white-headphones",
    name: "Wireless headphones",
    description: "Soft ear cushions and a light frame, comfortable all day.",
    category: "accessories",
    price: 4900,
    sizes: [],
    colors: ["black", "white"],
    photos: [photo(whiteHeadphones)],
    featured: true,
    isNew: true,
  },
  {
    id: "smart-speaker",
    name: "Round smart speaker",
    description: "A small speaker with a warm sound for any room.",
    category: "accessories",
    price: 3500,
    sizes: [],
    colors: ["grey"],
    photos: [photo(smartSpeaker)],
    featured: true,
    isNew: true,
    salePercent: 20,
  },
  {
    id: "table-lamp",
    name: "Bedside table lamp",
    description: "A cream shade on a slim metal stand.",
    category: "accessories",
    price: 2900,
    sizes: [],
    colors: [],
    photos: [photo(tableLamp)],
    featured: true,
  },
  {
    id: "stylus-pen",
    name: "Stylus pen",
    description: "A slim pen for writing and drawing on touch screens.",
    category: "accessories",
    price: 1900,
    sizes: [],
    colors: ["white"],
    photos: [photo(stylusPen)],
    fewLeft: true,
  },
]

const auraLook: StoredLook = {
  v: 1,
  preset: "classic",
  template: "aura",
  overrides: {
    heroCards: {
      large: {
        imageId: photoId(headphonesModel),
        badge: "New arrivals every week",
        title: "Gadgets you'll love.",
        buttonLabel: "Shop now",
        target: { kind: "all" },
      },
      top: { imageId: photoId(whiteHeadphones), title: "Best picks", target: { kind: "category", category: "accessories" } },
      bottom: { imageId: photoId(tableLamp), title: "20% off", target: { kind: "sale" } },
    },
    highlights: [
      { icon: "truck", title: "Delivery", text: "We bring your order to you around town." },
      { icon: "returns", title: "Exchanges", text: "Changed your mind? Exchange within 7 days." },
      { icon: "chat", title: "Help on WhatsApp", text: "Send us a message before or after you order." },
    ],
    sections: TEMPLATES.aura.defaultSections,
  },
}

const AURA: SampleShop = {
  ...COMMON,
  name: "Nova Corner",
  description: "Handy gadgets and everyday accessories.",
  currency: "USD",
  categories: ["accessories", "clothes", "shoes"],
  look: resolveLook(auraLook),
  products: [
    ...AURA_TECH,
    demo("white-sunglasses", { price: 1500, featured: true }),
    demo("blue-heels", { price: 3900 }),
    demo("wide-brim-hat", { price: 1800 }),
    demo("kente-shirt", { price: 2600 }),
  ],
  spotlight: null,
  offers: [],
}

/**
 * The /demo shop: the demo products (same photos, KES prices and flags) on
 * the Aura template, with every Aura block filled. Built by the same
 * builders as the gallery's samples (`sampleShopPage`), so the demo and the
 * previews never drift apart.
 */
export const DEMO_LOOK: StoredLook = {
  v: 1,
  preset: "classic",
  template: "aura",
  overrides: {
    heroCards: {
      large: {
        imageId: photoId(demoProduct("kente-crop-top")!.photos[0]),
        badge: "New arrivals every week",
        title: "Fresh looks for every day.",
        buttonLabel: "Shop now",
        target: { kind: "all" },
      },
      top: { imageId: photoId(demoProduct("wide-brim-hat")!.photos[0]), title: "Accessories", target: { kind: "category", category: "accessories" } },
      bottom: { imageId: photoId(demoProduct("blue-heels")!.photos[0]), title: "20% off", target: { kind: "sale" } },
    },
    highlights: auraLook.overrides?.highlights,
    sections: TEMPLATES.aura.defaultSections,
  },
}

export const DEMO_SAMPLE: SampleShop = {
  ...COMMON,
  name: `${BRAND_NAME} Demo`,
  description: `Sample products to show what your ${BRAND_NAME} shop can look like.`,
  currency: DEMO_CURRENCY,
  categories: ["clothes", "shoes", "accessories"],
  look: resolveLook(DEMO_LOOK),
  products: DEMO_PRODUCTS.map((p) => demo(p.id, p.id === "printed-top" || p.id === "blue-heels" ? { salePercent: 20 } : {})),
  spotlight: null,
  offers: [],
}

const emberLook: StoredLook = {
  v: 1,
  preset: "classic",
  template: "ember",
  overrides: {
    slides: [
      {
        imageId: photoId(demoProduct("wax-print-shirt")!.photos[0]),
        focusX: 50,
        focusY: 30,
        tag: "Update your wardrobe",
        title: "20% off selected styles",
        subtitle: "Find fresh pieces at friendly prices.",
        button: { target: { kind: "sale" } },
      },
      {
        imageId: photoId(demoProduct("kente-crop-top")!.photos[0]),
        focusX: 50,
        focusY: 30,
        tag: "New in",
        title: "Bold prints for the season",
        button: { target: { kind: "category", category: "clothes" } },
      },
      {
        imageId: photoId(demoProduct("leather-boots")!.photos[0]),
        focusX: 50,
        focusY: 55,
        title: "Step out in style",
        button: { target: { kind: "category", category: "shoes" } },
      },
    ],
    promoBanners: {
      square: { imageId: photoId(demoProduct("slip-dress")!.photos[0]), focusX: 50, focusY: 30, title: "Dresses and tops", target: { kind: "category", category: "clothes" } },
      wide: { imageId: photoId(demoProduct("wide-brim-hat")!.photos[0]), focusX: 50, focusY: 25, title: "Finishing touches", target: { kind: "category", category: "accessories" } },
    },
    sections: TEMPLATES.ember.defaultSections,
  },
}

const EMBER: SampleShop = {
  ...COMMON,
  name: "Zuri Wear",
  description: "Everyday clothes, shoes and accessories, picked with care. Order on WhatsApp and we bring them to you.",
  currency: "KES",
  categories: ["clothes", "shoes", "accessories"],
  look: resolveLook(emberLook),
  products: [
    demo("slip-dress", { featured: true, isNew: true }),
    demo("printed-top", { salePercent: 20, featured: true, isNew: true }),
    demo("white-sunglasses", { featured: true }),
    demo("kente-shirt", { featured: true }),
    demo("blue-heels", { salePercent: 20, featured: true }),
    demo("wide-brim-hat", { fewLeft: true }),
    demo("kente-crop-top", { featured: true }),
    demo("wax-print-shirt", { featured: true }),
    demo("leather-boots", { fewLeft: true, featured: true }),
  ],
  spotlight: null,
  offers: [],
}

const VOLT_TECH: SampleProduct[] = [
  { id: "volt-headphones", name: "Wireless headphones", description: "Soft ear cushions and a light frame, comfortable all day.", category: "audio", price: 4900, sizes: [], colors: ["black", "white"], photos: [photo(whiteHeadphones)], featured: true, isNew: true, salePercent: 20 },
  { id: "volt-speaker", name: "Round smart speaker", description: "A small speaker with a warm sound for any room.", category: "audio", price: 3500, sizes: [], colors: ["grey"], photos: [photo(smartSpeaker)], featured: true, isNew: true },
  { id: "volt-studio", name: "Studio headphones", description: "Closed-back headphones with a deep, clear sound.", category: "audio", price: 7900, sizes: [], colors: ["black"], photos: [photo(headphonesModel)], featured: true },
  { id: "volt-lamp", name: "Bedside table lamp", description: "A cream shade on a slim metal stand.", category: "other", price: 2900, sizes: [], colors: [], photos: [photo(tableLamp)], isNew: true },
  { id: "volt-stylus", name: "Stylus pen", description: "A slim pen for writing and drawing on touch screens.", category: "computers", price: 1900, sizes: [], colors: ["white"], photos: [photo(stylusPen)], fewLeft: true },
]

const voltLook: StoredLook = {
  v: 1,
  preset: "classic",
  template: "volt",
  overrides: {
    slides: [
      { imageId: photoId(headphonesModel), focusX: 50, focusY: 40, tag: "New in", title: "Sound you can feel", subtitle: "Headphones and speakers at friendly prices.", button: { target: { kind: "category", category: "audio" } } },
      { imageId: photoId(smartSpeaker), focusX: 50, focusY: 50, title: "20% off selected gadgets", button: { target: { kind: "sale" } } },
      { imageId: photoId(tableLamp), focusX: 50, focusY: 50, title: "Small things, big difference", button: { target: { kind: "all" } } },
    ],
    highlights: [
      { icon: "truck", title: "Delivery", text: "We bring your order to you around town." },
      { icon: "returns", title: "Exchanges", text: "Changed your mind? Exchange within 7 days." },
      { icon: "chat", title: "Help on WhatsApp", text: "Send us a message before or after you order." },
    ],
    promoBanners: {
      bannerLeft: { imageId: photoId(whiteHeadphones), focusX: 50, focusY: 50, title: "Best picks", target: { kind: "category", category: "audio" } },
    },
    sections: TEMPLATES.volt.defaultSections,
  },
}

const VOLT: SampleShop = {
  ...COMMON,
  name: "Nova Electro Hub",
  description: "Headphones, speakers and everyday gadgets. Order on WhatsApp and we bring them to you.",
  currency: "USD",
  categories: ["audio", "computers", "other"],
  look: resolveLook(voltLook),
  products: [
    ...VOLT_TECH,
    demo("white-sunglasses", { price: 1500, category: "accessories" }),
  ],
  spotlight: "volt-studio",
  offers: [],
}

export const SAMPLE_SHOPS: Record<TemplateId, SampleShop> = { classic: CLASSIC, metro: METRO, aura: AURA, ember: EMBER, volt: VOLT }
