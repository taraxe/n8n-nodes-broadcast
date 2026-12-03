# n8n-nodes-broadcast

Community nodes for [Broadcast](https://broadcastsocial.app): write a post once, adapt it to each network and publish it now or later on Bluesky, X, LinkedIn, Facebook, Instagram, Threads, YouTube, Mastodon and TikTok.

- **Broadcast**: create, read, approve and delete posts, upload media, list connected accounts, read stats.
- **Broadcast Trigger**: starts a workflow when a post is published, fails, or waits for your approval.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Compatibility](#compatibility)

## Installation

In n8n: **Settings > Community Nodes > Install**, then enter `n8n-nodes-broadcast`. See the [n8n guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

1. In Broadcast, open **My account > Integrations** and create an API key (`bc_…`).
2. Leave **Schedule without approval** unticked unless the workflow must publish on its own: without it, every post a workflow creates waits for your approval in Broadcast.
3. In n8n, create a **Broadcast API** credential and paste the key.

## Operations

| Resource | Operation | What it does |
| --- | --- | --- |
| Post | Create | Writes a post for the chosen accounts: at a date, now, or as a draft. By default it waits for your approval. |
| Post | Approve | Schedules a post waiting for approval (the key needs "Schedule without approval"). |
| Post | Get / Get Many / Delete | Reads one post, the schedule (by date range and status), or deletes a post. |
| Media | Upload | Stores an image or a video, from a binary field or a public URL, and returns its key for **Media Keys**. |
| Account | Get Many | The connected social accounts, with their project. |
| Stat | Get | Likes, comments, shares, followers and best posts over a period. |

**Extra JSON** on Create passes any other field of `POST /api/v1/posts` as it is: per-network texts (`overrides`), replies and threads (`replies`), per-network media (`mediaOverrides`), TikTok settings (`tiktok`)… See the [API reference](https://broadcastsocial.app/skill.md).

The Broadcast node can also be used as a tool by an n8n AI agent.

## Trigger

Pick the events: **Post Published**, **Post Failed** (every network or some of them), **Post Waiting for Approval**. When the workflow is activated, the node registers its address in Broadcast (`POST /api/v1/webhooks`) and removes it when deactivated.

Each call is signed (`Broadcast-Signature`, HMAC-SHA256); the node refuses a call with a wrong signature or older than 5 minutes. The output is `{ id, event, createdAt, data: { post } }`.

Broadcast only calls public `https` addresses: the n8n instance must be reachable from the internet (n8n Cloud, or a server with a domain and TLS). A local `http://localhost` n8n cannot receive events.

## Compatibility

Built with `@n8n/node-cli` 1.4 and tested on n8n 2.50.

## Resources

- [Broadcast](https://broadcastsocial.app)
- [n8n community nodes](https://docs.n8n.io/integrations/#community-nodes)

## License

MIT
