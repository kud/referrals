import type { Offer } from "@/lib/offers"

// Sample data for previews and local builds. It mirrors the shape of the live
// Notion rows: no amounts (`you_get`, `owner_gets` and `checked` stay empty by
// design), a country and a terms link on most rows, and placeholder codes.
const sample = (
  offer: Pick<Offer, "id" | "brand" | "category"> & Partial<Offer>,
): Offer => ({
  country: null,
  youGet: null,
  ownerGets: null,
  code: null,
  url: null,
  termsUrl: null,
  checkedAt: null,
  ...offer,
})

export const fixtureOffers: Offer[] = [
  sample({
    id: "boursorama",
    brand: "Boursorama",
    category: "Banking",
    country: "France",
    code: "SAMPLE-BRS",
    url: "https://www.boursorama.com/",
    termsUrl: "https://www.boursorama.com/",
  }),
  sample({
    id: "revolut",
    brand: "Revolut",
    category: "Banking",
    country: "Europe",
    url: "https://www.revolut.com/",
    termsUrl: "https://www.revolut.com/",
  }),
  sample({
    id: "octopus-energy",
    brand: "Octopus Energy",
    category: "Energy",
    country: "France",
    code: "SAMPLE-OCTO",
    url: "https://octopusenergy.fr/",
    termsUrl: "https://octopusenergy.fr/",
  }),
  sample({
    id: "back-market",
    brand: "Back Market",
    category: "Shopping",
    country: "France",
    code: "SAMPLE-BM",
    url: "https://www.backmarket.fr/",
  }),
  sample({
    id: "uber",
    brand: "Uber",
    category: "Transport",
    code: "SAMPLE-UBER",
    url: "https://www.uber.com/",
    termsUrl: "https://www.uber.com/",
  }),
]
