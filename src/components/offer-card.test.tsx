import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { OfferCard } from "@/components/offer-card"
import { fixtureOffers } from "@/lib/fixtures"
import type { Offer } from "@/lib/offers"

const bare: Offer = {
  id: "revolut",
  brand: "Revolut",
  category: "Other",
  country: null,
  youGet: null,
  ownerGets: null,
  code: null,
  url: "https://revolut.example/ref",
  termsUrl: null,
  checkedAt: null,
}

describe("OfferCard", () => {
  it("renders a row from today's columns without empty rows", () => {
    const html = renderToStaticMarkup(<OfferCard offer={bare} />)

    expect(html).toContain("Revolut")
    expect(html).toContain('rel="sponsored noopener"')
    expect(html).toContain("No code needed")
    expect(html).not.toContain("offer-rewards")
    expect(html).not.toContain("offer-foot")
    expect(html).not.toContain("You get")
    expect(html).not.toContain("Checked")
    expect(html).not.toContain("Terms")
    expect(html).not.toContain(" · ")
  })

  it("shows rewards, code, checked date and terms when present", () => {
    const html = renderToStaticMarkup(
      <OfferCard
        offer={{
          ...bare,
          youGet: "Three months of Premium",
          code: "ERW123",
          checkedAt: "2026-11-08",
          termsUrl: "https://revolut.example/terms",
        }}
        linkToPage
      />,
    )

    expect(html).toContain("You get")
    expect(html).not.toContain("Erwann gets")
    expect(html).toContain("ERW123")
    expect(html).toContain("8 Nov 2026")
    expect(html).toContain('href="/revolut"')
    expect(html).toContain("Terms")
  })

  it("links the official terms accessibly when terms_url is set", () => {
    const html = renderToStaticMarkup(
      <OfferCard
        offer={{ ...bare, termsUrl: "https://revolut.example/terms" }}
      />,
    )

    expect(html).toMatch(
      /<a href="https:\/\/revolut\.example\/terms"[^>]*rel="noopener"[^>]*>Terms/,
    )
    expect(html).toContain("for Revolut (opens in a new tab)")
    expect(html).not.toContain("Checked")
  })

  it("shows the country when set and nothing dangling when not", () => {
    const withCountry = renderToStaticMarkup(
      <OfferCard offer={{ ...bare, country: "France" }} />,
    )
    expect(withCountry).toContain("France")

    const without = renderToStaticMarkup(<OfferCard offer={bare} />)
    expect(without).not.toContain("France")
  })

  it("renders every fixture, shaped like the live rows, without amounts", () => {
    expect(fixtureOffers.length).toBeGreaterThan(0)
    expect(fixtureOffers.some((offer) => offer.country)).toBe(true)
    expect(fixtureOffers.some((offer) => offer.termsUrl)).toBe(true)
    expect(fixtureOffers.some((offer) => !offer.termsUrl)).toBe(true)

    for (const offer of fixtureOffers) {
      expect(offer.id).not.toBe("airbnb")
      expect(offer.youGet).toBeNull()
      expect(offer.ownerGets).toBeNull()
      expect(offer.checkedAt).toBeNull()

      const html = renderToStaticMarkup(<OfferCard offer={offer} />)
      expect(html).not.toContain("offer-rewards")
      expect(html).not.toContain("Checked")
      expect(html).not.toContain("You get")
      expect(html).not.toContain("undefined")
      expect(html).not.toContain("null")
      expect(html.includes("Terms")).toBe(Boolean(offer.termsUrl))
    }
  })
})
