import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type {
  GetDatabaseResponse,
  PageObjectResponse,
  QueryDataSourceResponse,
} from "@notionhq/client"
import {
  getNotionOffers,
  queryAll,
  resetDataSourceCache,
  resolveDataSourceId,
  toOffer,
  withUniqueIds,
  type NotionClient,
  type NotionPage,
  type NotionQueryResult,
} from "@/lib/notion"
import { resolveSource } from "@/lib/offers"

const row = (index: number): NotionPage => ({
  id: `page-${index}`,
  properties: { name: { title: [{ plain_text: `Brand ${index}` }] } },
})

const fullPage = (index: number, brand = `Brand ${index}`): PageObjectResponse =>
  ({
    object: "page",
    id: `page-${index}`,
    url: `https://www.notion.so/page-${index}`,
    properties: {
      name: { id: "title", type: "title", title: [{ plain_text: brand }] },
      type: {
        id: "type",
        type: "select",
        select: { id: "sel-1", name: "finance", color: "blue" },
      },
      code: {
        id: "code",
        type: "rich_text",
        rich_text: [{ plain_text: `CODE${index}` }],
      },
    },
  }) as unknown as PageObjectResponse

const databaseResponse = (
  databaseId: string,
  dataSourceIds: string[],
): GetDatabaseResponse =>
  ({
    object: "database",
    id: databaseId,
    title: [],
    data_sources: dataSourceIds.map((id) => ({ id, name: "Offers" })),
  }) as unknown as GetDatabaseResponse

const queryResponse = (
  results: QueryDataSourceResponse["results"],
  nextCursor: string | null = null,
): QueryDataSourceResponse =>
  ({
    object: "list",
    type: "page_or_data_source",
    page_or_data_source: {},
    results,
    has_more: nextCursor !== null,
    next_cursor: nextCursor,
  }) as unknown as QueryDataSourceResponse

const makeClient = (overrides?: {
  retrieve?: ReturnType<typeof vi.fn>
  query?: ReturnType<typeof vi.fn>
}) => {
  const retrieve =
    overrides?.retrieve ??
    vi.fn(async ({ database_id }: { database_id: string }) =>
      databaseResponse(database_id, ["ds-1"]),
    )
  const query =
    overrides?.query ??
    vi.fn(async () => queryResponse([fullPage(1, "Boursorama")]))

  const client = {
    databases: { retrieve },
    dataSources: { query },
  } as unknown as NotionClient

  return { client, retrieve, query }
}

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

describe("resolveDataSourceId", () => {
  beforeEach(() => {
    resetDataSourceCache()
  })

  it("resolves data_sources[0].id and caches it across sequential and concurrent calls", async () => {
    const { client, retrieve } = makeClient({
      retrieve: vi.fn(async () =>
        databaseResponse("db-1", ["ds-primary", "ds-secondary"]),
      ),
    })

    const [first, second] = await Promise.all([
      resolveDataSourceId(client, "db-1"),
      resolveDataSourceId(client, "db-1"),
    ])
    const third = await resolveDataSourceId(client, "db-1")

    expect(first).toBe("ds-primary")
    expect(second).toBe("ds-primary")
    expect(third).toBe("ds-primary")
    expect(retrieve).toHaveBeenCalledTimes(1)
    expect(retrieve).toHaveBeenCalledWith({ database_id: "db-1" })
  })

  it("throws when data_sources is empty and retries on the next call", async () => {
    const retrieve = vi
      .fn()
      .mockResolvedValueOnce(databaseResponse("db-empty", []))
      .mockResolvedValueOnce(databaseResponse("db-empty", ["ds-recovered"]))
    const { client } = makeClient({ retrieve })

    await expect(resolveDataSourceId(client, "db-empty")).rejects.toThrow(
      "Notion database db-empty exposes no data source",
    )
    await expect(resolveDataSourceId(client, "db-empty")).resolves.toBe(
      "ds-recovered",
    )
    expect(retrieve).toHaveBeenCalledTimes(2)
  })

  it("throws when retrieve returns a partial database without data_sources", async () => {
    const { client } = makeClient({
      retrieve: vi.fn(async () => ({
        object: "database",
        id: "db-partial",
      })),
    })

    await expect(resolveDataSourceId(client, "db-partial")).rejects.toThrow(
      "Notion database db-partial exposes no data source",
    )
  })
})

describe("getNotionOffers", () => {
  beforeEach(() => {
    resetDataSourceCache()
    vi.stubEnv("NOTION_API_KEY", "secret-token")
    vi.stubEnv("NOTION_DATABASE_ID", "db-referrals")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("returns a configuration error when env vars are missing", async () => {
    vi.stubEnv("NOTION_API_KEY", "")
    vi.stubEnv("NOTION_DATABASE_ID", "")

    await expect(getNotionOffers()).resolves.toEqual({
      offers: [],
      error: "Server configuration error",
    })
  })

  it("resolves the data source, follows pagination, filters non-page rows, and caches the data source id", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce(
        queryResponse(
          [
            fullPage(1, "Boursorama"),
            { object: "page", id: "partial-1" },
            { object: "data_source", id: "child-ds" },
          ] as QueryDataSourceResponse["results"],
          "cursor-2",
        ),
      )
      .mockResolvedValueOnce(queryResponse([fullPage(2, "Revolut")], null))
      .mockResolvedValueOnce(queryResponse([fullPage(3, "Octopus")], null))
    const { client, retrieve } = makeClient({ query })

    const first = await getNotionOffers(client)
    const second = await getNotionOffers(client)

    expect(first.error).toBeNull()
    expect(first.offers.map((offer) => offer.brand)).toEqual([
      "Boursorama",
      "Revolut",
    ])
    expect(second.error).toBeNull()
    expect(second.offers.map((offer) => offer.brand)).toEqual(["Octopus"])

    expect(retrieve).toHaveBeenCalledTimes(1)
    expect(retrieve).toHaveBeenCalledWith({ database_id: "db-referrals" })
    expect(query).toHaveBeenNthCalledWith(1, {
      data_source_id: "ds-1",
      start_cursor: undefined,
      page_size: 100,
    })
    expect(query).toHaveBeenNthCalledWith(2, {
      data_source_id: "ds-1",
      start_cursor: "cursor-2",
      page_size: 100,
    })
    expect(query).toHaveBeenNthCalledWith(3, {
      data_source_id: "ds-1",
      start_cursor: undefined,
      page_size: 100,
    })
  })

  it("returns an error when the database exposes no data source", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const { client, query } = makeClient({
      retrieve: vi.fn(async () => databaseResponse("db-referrals", [])),
    })

    const result = await getNotionOffers(client)

    expect(result).toEqual({ offers: [], error: "Failed to fetch offers" })
    expect(query).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledTimes(1)
  })

  it("evicts the cached data source id when dataSources.query fails so a later call re-resolves", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const retrieve = vi
      .fn()
      .mockResolvedValueOnce(databaseResponse("db-referrals", ["ds-old"]))
      .mockResolvedValueOnce(databaseResponse("db-referrals", ["ds-new"]))
    const query = vi
      .fn()
      .mockRejectedValueOnce(new Error("object_not_found"))
      .mockResolvedValueOnce(queryResponse([fullPage(1, "Boursorama")]))
    const { client } = makeClient({ retrieve, query })

    const failed = await getNotionOffers(client)
    const recovered = await getNotionOffers(client)

    expect(failed).toEqual({ offers: [], error: "Failed to fetch offers" })
    expect(recovered.error).toBeNull()
    expect(recovered.offers.map((offer) => offer.brand)).toEqual(["Boursorama"])
    expect(retrieve).toHaveBeenCalledTimes(2)
    expect(query).toHaveBeenNthCalledWith(1, {
      data_source_id: "ds-old",
      start_cursor: undefined,
      page_size: 100,
    })
    expect(query).toHaveBeenNthCalledWith(2, {
      data_source_id: "ds-new",
      start_cursor: undefined,
      page_size: 100,
    })
    expect(errorSpy).toHaveBeenCalledTimes(1)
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
