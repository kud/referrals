import { afterEach, describe, expect, it, vi } from "vitest"
import {
  firstDataSourceId,
  getNotionOffers,
  queryAll,
  toOffer,
  withUniqueIds,
  type NotionPage,
  type NotionQueryResult,
} from "@/lib/notion"
import { resolveSource } from "@/lib/offers"

const row = (index: number): NotionPage => ({
  id: `page-${index}`,
  properties: { name: { title: [{ plain_text: `Brand ${index}` }] } },
})

describe("queryAll", () => {
  it("follows next_cursor until Notion says there is nothing more", async () => {
    const rows = Array.from({ length: 250 }, (_, index) => row(index))
    const query = vi.fn(async (cursor?: string): Promise<NotionQueryResult> => {
      const start = cursor ? Number(cursor) : 0
      const end = Math.min(start + 100, rows.length)
      return {
        results: rows.slice(start, end),
        has_more: end < rows.length,
        next_cursor: end < rows.length ? String(end) : null,
      }
    })

    const results = await queryAll(query)

    expect(results).toHaveLength(250)
    expect(query).toHaveBeenCalledTimes(3)
    expect(query.mock.calls.map(([cursor]) => cursor)).toEqual([
      undefined,
      "100",
      "200",
    ])
    expect((results.at(-1) as NotionPage).id).toBe("page-249")
  })

  it("stops after one call when everything fits", async () => {
    const query = vi.fn(async () => ({
      results: [row(1)],
      has_more: false,
      next_cursor: null,
    }))

    expect(await queryAll(query)).toHaveLength(1)
    expect(query).toHaveBeenCalledTimes(1)
  })
})

describe("toOffer", () => {
  it("reads every column when present", () => {
    const offer = toOffer({
      id: "x",
      properties: {
        name: { title: [{ plain_text: "Octopus Energy" }] },
        type: { select: { name: "Energy" } },
        code: { rich_text: [{ plain_text: "ERW" }, { plain_text: "123" }] },
        url: { url: "https://octopus.example/ref" },
        country: { select: { name: "France" } },
        you_get: { rich_text: [{ plain_text: "€50 credit" }] },
        owner_gets: { rich_text: [{ plain_text: "€50 credit too" }] },
        terms_url: { url: "https://octopus.example/terms" },
        checked: { date: { start: "2026-11-12T09:00:00.000+01:00" } },
      },
    })

    expect(offer).toEqual({
      id: "octopus-energy",
      brand: "Octopus Energy",
      category: "Energy",
      country: "France",
      youGet: "€50 credit",
      ownerGets: "€50 credit too",
      code: "ERW123",
      url: "https://octopus.example/ref",
      termsUrl: "https://octopus.example/terms",
      checkedAt: "2026-11-12",
    })
  })

  it("keeps an offer without the optional columns", () => {
    const offer = toOffer({
      id: "x",
      properties: {
        name: { title: [{ plain_text: "Revolut" }] },
        url: { rich_text: [{ plain_text: "https://revolut.example/ref" }] },
        you_get: { rich_text: [] },
      },
    })

    expect(offer).toMatchObject({
      brand: "Revolut",
      category: "Other",
      url: "https://revolut.example/ref",
      youGet: null,
      ownerGets: null,
      country: null,
      termsUrl: null,
      checkedAt: null,
      code: null,
    })
  })

  it("skips a row without a name", () => {
    expect(toOffer({ id: "x", properties: {} })).toBeNull()
  })
})

describe("withUniqueIds", () => {
  it("numbers duplicate slugs and moves reserved ones aside", () => {
    const base = toOffer(row(1))!
    const ids = withUniqueIds([
      { ...base, id: "uber" },
      { ...base, id: "uber" },
      { ...base, id: "api" },
    ]).map((offer) => offer.id)

    expect(ids).toEqual(["uber", "uber-2", "api-offer"])
  })
})

describe("resolveSource", () => {
  it("reads Notion in production and fixtures elsewhere", () => {
    expect(resolveSource({ VERCEL_ENV: "production" })).toBe("notion")
    expect(resolveSource({ VERCEL_ENV: "preview" })).toBe("fixtures")
    expect(resolveSource({})).toBe("fixtures")
  })

  it("lets REFERRALS_SOURCE override", () => {
    expect(
      resolveSource({ VERCEL_ENV: "production", REFERRALS_SOURCE: "fixtures" }),
    ).toBe("fixtures")
    expect(resolveSource({ REFERRALS_SOURCE: "notion" })).toBe("notion")
  })
})

describe("firstDataSourceId", () => {
  it("takes the first data source", () => {
    expect(
      firstDataSourceId({ data_sources: [{ id: "first" }, { id: "second" }] }),
    ).toBe("first")
  })

  it("throws when the database exposes none", () => {
    expect(() => firstDataSourceId({ data_sources: [] })).toThrow()
    expect(() => firstDataSourceId({ object: "database" })).toThrow()
  })
})

describe("getNotionOffers", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const stubNotion = (database: object) => {
    vi.stubEnv("NOTION_API_KEY", "test-key")
    vi.stubEnv("NOTION_DATABASE_ID", "db-1")
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const { pathname } = new URL(String(url))
      const body = pathname.endsWith("/databases/db-1")
        ? database
        : { results: [row(1)], has_more: false, next_cursor: null }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    })
    vi.stubGlobal("fetch", fetchMock)
    return () =>
      fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)
  }

  it("resolves the data source, then queries it", async () => {
    const paths = stubNotion({
      object: "database",
      data_sources: [{ id: "ds-1" }],
    })

    const { offers, error } = await getNotionOffers()

    expect(error).toBeNull()
    expect(offers.map((offer) => offer.brand)).toEqual(["Brand 1"])
    expect(paths()).toEqual([
      "/v1/databases/db-1",
      "/v1/data_sources/ds-1/query",
    ])
  })

  it("reports an error when there is no data source", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    stubNotion({ object: "database", data_sources: [] })

    expect(await getNotionOffers()).toEqual({
      offers: [],
      error: "Failed to fetch offers",
    })
  })
})
