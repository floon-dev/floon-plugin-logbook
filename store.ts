// The sessions read so far, in a file each. Agents delete old ones, Claude
// Code after 30 days: what they did stays here.

import { mkdir, readdir, rename } from "node:fs/promises";
import { join } from "node:path";
import type { AgentSession, SessionWork } from "floon";
import { addressesIn } from "./systems";
import type { Session } from "./work";

export interface Kept extends Session {
  format: number;
  /** Its last change and size when it was read, and when that was. */
  updated: number;
  size: number;
  read: number;
}

export const keyOf = ({ agent, id }: AgentSession): string => `${agent}-${id}`;

/** Counts up when more is kept: sessions kept before are read again, while their agent has them. */
const FORMAT = 1;

/** What is kept of what floon told: not the prompts, only the addresses in them. */
export function keep(session: AgentSession, project: { name: string; root: string }, work: SessionWork): Kept {
  return {
    format: FORMAT,
    key: keyOf(session),
    agent: session.agent,
    root: project.root,
    project: project.name,
    title: session.title,
    updated: session.updated,
    size: session.size ?? 0,
    read: Date.now(),
    commits: work.commits,
    stretches: work.stretches.map(({ began, ended, branch, prompt, tokens }) => {
      const addresses = prompt ? addressesIn(prompt) : [];
      return { began, ended, tokens, ...(branch && { branch }), ...(addresses.length && { addresses }) };
    }),
  };
}

export class Store {
  readonly sessions = new Map<string, Kept>();
  private folder: string;

  constructor(data: string) {
    this.folder = join(data, "sessions");
  }

  async load(): Promise<void> {
    await mkdir(this.folder, { recursive: true });
    const files = (await readdir(this.folder)).filter((name) => name.endsWith(".json"));
    await Promise.all(
      files.map(async (name) => {
        try {
          const session = (await Bun.file(join(this.folder, name)).json()) as Kept;
          // One of an older format counts as it is, until it is read again.
          this.sessions.set(session.key, session.format === FORMAT ? session : { ...session, updated: 0, read: 0 });
        } catch (error) {
          console.error(`${name} cannot be read:`, error);
        }
      }),
    );
  }

  async save(session: Kept): Promise<void> {
    this.sessions.set(session.key, session);
    const file = join(this.folder, `${session.key}.json`);
    // Whole or not at all.
    await Bun.write(`${file}.new`, JSON.stringify(session));
    await rename(`${file}.new`, file);
  }
}
