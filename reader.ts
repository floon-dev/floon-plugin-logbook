// Reads what floon knows of the work in each session, one after the other,
// and again once there is news. Also while nobody looks: then the page is
// there at once, and has what agents delete later.

import { floon, type AgentSession, type ProjectId } from "floon";
import { type Store, keep, keyOf } from "./store";
import { MINUTE } from "./work";

/** How often a session that goes on is read: while somebody looks, and else. */
const OFTEN = MINUTE / 4;
const SELDOM = 10 * MINUTE;
/** So long after a session's end its work may still be committed. */
const LATER = 24 * 60 * MINUTE;
/** One that could not be read is tried again after this, or once it changes. */
const RETRY = 60 * MINUTE;
/** More sessions than this are worth saying how far it is. */
const MANY = 3;
/** The longest rest between two sessions. */
const MOST_REST = 2000;

interface Due {
  session: AgentSession;
  project: { id: ProjectId; name: string; root: string };
}

export class Reader {
  /** How far it is with many. */
  progress?: { done: number; total: number };
  /** Those that could not be read: when they had changed last, and when it was tried. */
  private failed = new Map<string, { updated: number; tried: number }>();
  private running?: Promise<void>;
  /** There was news while it ran. */
  private again = false;

  constructor(
    private store: Store,
    /** The projects somebody looks at. */
    private watched: () => ProjectId[],
    /** Told of news, at most once a second. */
    private changed: () => void,
  ) {}

  start(): void {
    floon.on("agent.sessions", () => void this.read());
    setInterval(() => void this.read(), OFTEN);
  }

  /** Reads all that is new; settles once it did. */
  read(): Promise<void> {
    this.again = true;
    this.running ??= this.readAll().finally(() => (this.running = undefined));
    return this.running;
  }

  private async readAll(): Promise<void> {
    while (this.again) {
      this.again = false;
      await this.readDue();
    }
  }

  private async readDue(): Promise<void> {
    try {
      const watched = this.watched();
      const all = await this.due(watched);
      let told = Date.now();
      for (const [done, { session, project }] of all.entries()) {
        // Somebody opened the page meanwhile: what they look at comes first.
        if (this.watched().some((project) => !watched.includes(project))) {
          this.again = true;
          return;
        }
        if (all.length > MANY) this.progress = { done, total: all.length };
        if (this.progress && Date.now() - told > 1000) {
          told = Date.now();
          this.changed();
        }
        const began = Date.now();
        await this.readOne(session, project);
        // While nobody waits for it, at most half of the time.
        if (!this.watched().length) await Bun.sleep(Math.min(Date.now() - began, MOST_REST));
      }
      this.progress = undefined;
      if (all.length) this.changed();
    } catch (error) {
      console.error("Not read:", error);
    } finally {
      this.progress = undefined;
    }
  }

  private async readOne(session: AgentSession, project: Due["project"]): Promise<void> {
    try {
      const { agent, id } = session;
      const work = await floon.call("agent.read_work", { project: project.id, agent, session: id });
      await this.store.save(keep(session, project, work));
      this.failed.delete(keyOf(session));
    } catch (error) {
      this.failed.set(keyOf(session), { updated: session.updated, tried: Date.now() });
      console.error(`${keyOf(session)} cannot be read:`, error);
    }
  }

  /** The sessions with something new: those of a project somebody looks at first, and the latest. */
  private async due(watched: ProjectId[]): Promise<Due[]> {
    const [{ workspace }, { sessions }] = await Promise.all([floon.now("workspace.changed"), floon.now("agent.sessions")]);
    const due = workspace.projects.flatMap((project) =>
      (sessions.projects[project.id] ?? []).filter((session) => this.isDue(session)).map((session) => ({ session, project })),
    );
    const first = ({ project }: Due) => Number(watched.includes(project.id));
    return due.sort((a, b) => first(b) - first(a) || b.session.updated - a.session.updated);
  }

  private isDue(session: AgentSession): boolean {
    const key = keyOf(session);
    const before = this.store.sessions.get(key);
    const failed = this.failed.get(key);
    if (failed?.updated === session.updated && Date.now() - failed.tried < RETRY) return false;
    if (!before) return true;
    const ago = Date.now() - before.read;
    if (before.updated !== session.updated || before.size !== (session.size ?? 0)) {
      return ago > (this.watched().length ? OFTEN : SELDOM);
    }
    // Its work may have been committed since.
    return before.read < session.updated * 1000 + LATER && ago > SELDOM;
  }
}
