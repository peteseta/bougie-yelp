# BougieYelp

My website and blog, at [notbeli.blog](https://notbeli.blog). Built with [Astro](https://astro.build) as a static site and hosted on Cloudflare.

## Commands

| Command        | What it does                                            |
| -------------- | ------------------------------------------------------- |
| `pnpm dev`     | Run the site locally                                    |
| `pnpm build`   | Fetch details of any new links, then build into `dist/` |
| `pnpm preview` | Serve the built site                                    |
| `pnpm check`   | Check types                                             |
| `pnpm lint`    | Check the code                                          |
| `pnpm format`  | Format the code                                         |

Copy `.env.example` to `.env` for the Spotify playlist on the about page. The site builds without it.

## Writing

Posts are MDX files in `src/content/blog/YYYY/MM/`. Push to deploy. [AGENTS.md](AGENTS.md) describes the post types and their fields.
