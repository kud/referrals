export const site = {
  url: "https://referrals.kud.io",
  name: "Referral links",
  owner: {
    name: "Erwann Mest",
    firstName: "Erwann",
    initials: "EM",
    url: "https://kud.io",
    sameAs: ["https://github.com/kud", "https://twitter.com/_kud"],
  },
  source: "https://github.com/kud/referrals",
  title: "Erwann's referral codes: Boursorama, Revolut, Octopus…",
  description:
    "Referral links I actually use, for Boursorama, Revolut, Octopus Energy and more, each with its country and a link to the official terms.",
  headline: "Services I use, with my referral links",
  intro:
    "These are the banks, apps and suppliers I pay for myself and would recommend without any bonus. If one suits you, signing up through my link usually gets us both something.",
  disclosure:
    "These are referral links from Erwann Mest: I get a reward when you use one, and it never costs you more.",
  steps: [
    "Copy the code or open the link.",
    "Sign up as you normally would.",
    "Where the offer includes a bonus for you, we both get one.",
  ],
  faq: [
    {
      question: "Do I pay more?",
      answer:
        "No. You pay exactly what you’d pay signing up directly, and some offers add a bonus for you on top.",
    },
    {
      question: "What do you get?",
      answer:
        "Usually a one-off bonus once you’ve signed up, paid by the service rather than by you. Amounts change often, so none are quoted here: the terms link on each offer leads to the official conditions.",
    },
  ],
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

export const formatDate = (iso: string) => dateFormatter.format(new Date(iso))

const monthFormatter = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

export const formatMonth = (iso: string) => monthFormatter.format(new Date(iso))

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
