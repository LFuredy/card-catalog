// Shared types and helpers for The Market page (news is fetched live; nothing here is made up).

export type MarketSport = "baseball" | "football" | "hockey";
export type MarketTopic = "new" | "finds" | "events";

export type MarketItem = {
  id: string;
  title: string;
  link: string;
  source: string;
  published: string; // ISO date from the source's feed
  summary?: string;
  image?: string;
  sports: MarketSport[];
  topics: MarketTopic[];
};

export type MarketResponse = {
  fetchedAt: string;
  items: MarketItem[];
  sources: { name: string; ok: boolean; count: number }[];
};

export const SPORT_LABELS: Record<MarketSport, string> = {
  baseball: "⚾ Baseball",
  football: "🏈 Football",
  hockey: "🏒 Hockey",
};

export const TOPIC_LABELS: Record<MarketTopic, string> = {
  new: "🆕 New cards",
  finds: "💎 Cool finds",
  events: "🎪 Shows & events",
};
