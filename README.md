# Logbook for floon

See how long each task took, for the agents and for you, and what it cost.
Without a timer: [floon](https://floon.dev) knows when your agents worked, and
Logbook finds the task in your commits and branches.

- **For each task:** how long agents worked on it, how long you did, what the
  tokens cost, on which days, with which models, and the commits. Over days,
  sessions and projects.
- **By day:** in a chart. Click a day or week to see what was done in it.
- **Search and filters:** find a task by its id, title, commits or session, in
  any time, project and agent. The totals and the chart follow.
- **A summary to copy,** for a ticket or an invoice.
- **From the start:** the sessions your agents still have count too.

It works with Claude Code, Codex, OpenCode and Antigravity.

## Add it

In floon, open **Plugins › Discover** and choose Logbook. Or in a terminal:

```sh
floon plugin add logbook
```

It needs floon 0.5.0 or newer. Open **Logbook** from the `+` of the tabs, or
with Alt+X.

From when you add it, it reads your sessions in the background, and goes on as
your agents work: the page is there at once. With floon as a service it does so
without a window too. Days are those of the computer floon runs on.

It starts with the last 30 days of the project you are in. Type to search,
from anywhere on the page; Enter goes to the first result, Esc clears it.

## From the command line

For you and your agents, such as to put into a ticket what it took:

```sh
floon plugin run logbook summary    # the task of your branch, or the last one worked on
floon plugin run logbook today      # all that was done today, by task
floon plugin show logbook logbook --choose "All time" --choose "/#12"   # search the page
```

The first two are in the list (Alt+X) too, and copy the text.
`floon plugin guide --agents on` has your agents know about it.

## How it finds the task

There is nothing to sort. All work since your last commit belongs to the next
one, and its task is the first of these it finds:

1. An id in the commit message
2. An id in the name of the branch
3. A link to one task in your prompts for it
4. The branch itself, unless all work ends up there, as on `main` or `dev`

| System | Ids it knows |
|---|---|
| ClickUp | `#86abc1234`, `CU-86abc1234`, `SHOP-12`, links |
| Jira, Linear and others | `SHOP-12`, links |
| GitHub, GitLab | `#12` in the first line, `Fixes #12` below it, links |
| Yours | Set a pattern in the plugin's settings |

Work without any of these stays with its session, with the time of each commit.

## How it counts

- **Agents:** from your prompt to the end of the turn, without the time a
  question waited for you. Two at once count twice.
- **You:** an estimate. The time between an answer and your next prompt counts
  if it is short: up to 5 minutes, which you can change. Two agents at once
  count once.
- **Cost:** what the tokens cost at API prices, by the list of
  [models.dev](https://models.dev). A subscription costs you something else. It
  is a little too low: agents do not record all they send, such as when they
  sum up a long conversation.
- **Commits made in one go** share the work before them, by how much each
  changed.

## What it may do

- See your projects
- Read when your agents worked, and your prompts for the links in them
- Read git, for your commits and the remotes
- Fetch the list of prices from models.dev: nothing is sent there

What it knows stays on your computer: times, tokens, commit messages, and the
addresses in your prompts, but not the prompts. It is kept when an agent
deletes the session, as Claude Code does after 30 days.

## Working on it

```sh
floon plugin add .          # from this folder: it restarts on each change
floon plugin check          # manifest and types
bun test
```

| File | What is in it |
|---|---|
| `systems/` | How each ticket system names tasks, a file each |
| `tasks.ts`, `branches.ts` | Where to look for the task of a piece of work |
| `commits.ts`, `own-time.ts` | Which work led to a commit; your own time |
| `report.ts`, `work.ts`, `prices.ts` | All of it by task and day, with its cost |
| `reader.ts`, `store.ts`, `places.ts` | What floon tells, and keeping it |
| `view.ts`, `words.ts` | The page |
| `commands.ts` | What the commands answer |
| `filter.ts`, `period.ts` | What it is narrowed down to: search, project, agent, dates |

**To add a ticket system,** write a file like `systems/jira.ts` and name it in
`systems/index.ts`. It says how to find a task in a text, in a branch and by the
address of its page, or only some of these.

MIT licensed.
