import { describe, expect, it } from "vitest"
import sitemap from "@/app/sitemap"
import {
  offerDescription,
  offerIntro,
  offerStructuredData,
  offerTitle,
} from "@/lib/offer-seo"
import type { Offer } from "@/lib/offers"
import { latestCheck } from "@/lib/offers"

const row: Offer = {
  id: "revolut",
  brand: "Revolut",
  category: "Banking",
  country: "Europe",
  youGet: null,
  ownerGets: null,
  code: null,
  url: "https://revolut.example/ref",
  termsUrl: "https://revolut.example/terms",
  checkedAt: null,
}

describe("offer SEO without amounts or a checked date", () => {
  it("never mentions a check or a reward that the row lacks", () => {
    for (const text of [
      offerTitle(row),
      offerDescription(row),
      offerIntro(row),
    ]) {
      expect(text.toLowerCase()).not.toContain("checked")
      expect(text).not.toContain("what you get")
      expect(text).not.toContain("undefined")
    }
    expect(offerTitle(row)).toBe("Revolut referral code")
  })

  it("promises a check only when there is a date", () => {
    const dated = { ...row, checkedAt: "2026-11-08" }
    expect(offerTitle(dated)).toBe("Revolut referral code (checked November 2026)")
    expect(offerIntro(dated)).toContain("when I last checked it")
  })

  it("omits dateModified from the structured data", () => {
    const page = offerStructuredData(row)["@graph"][0]
    expect(page).not.toHaveProperty("dateModified")
  })

  it("leaves lastmod out of the sitemap and keeps the home entry", async () => {
    expect(latestCheck([row])).toBeNull()
    const entries = await sitemap()
    expect(entries.length).toBeGreaterThan(1)
    for (const entry of entries) {
      expect(entry).not.toHaveProperty("lastModified")
    }
  })
})
