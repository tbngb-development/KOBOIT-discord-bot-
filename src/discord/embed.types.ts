/** Serializable embed DTO. Keeps discord.js types out of the domain/queue. */
export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title: string;
  description?: string;
  color?: number;
  url?: string;
  timestamp?: string;
  fields?: DiscordEmbedField[];
  footer?: { text: string };
}
