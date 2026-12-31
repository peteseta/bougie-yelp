# Agent Documentation

This file contains observations about the codebase structure and conventions for future AI agents working on this project.

## Site Structure

The site is a portfolio with a blog in it, built with Astro as static files.

- `src/data/sections.ts` lists the sections: the words on the home page, their addresses and descriptions. Blog posts can belong to the ones in `POST_SECTIONS`.
- `src/pages/` has a page per section. The feed is at `/blog/`, with `/blog/writing/`, `/blog/weblog/` and `/blog/devlog/` as filters. Posts are at `/posts/<slug>/`. There are no tags.
- `src/content/work/` holds the jobs and projects on the software engineering page (`tools` lists logos from `src/assets/tools/`), and `src/data/releases.json` the music.
- The GitHub grid on the software engineering page is fetched at build time (`src/utils/github.ts`), so it is as fresh as the last deploy.
- `src/data/currently.json` holds the reading list and the playlist on the about page.
- `src/scripts/menu/` draws the animated section names, and `src/scripts/sketch.ts` uses the same drawings inside pages: the "writing" and "links" headings, and the drawing above the lists on the about page. `src/scripts/menu/motion.ts` is how they all slow down and speed up. `src/og/` draws the social previews at build time.
- `src/scripts/scribble.ts` is a small pencil drawing for the page itself: the contents, the rings round footnote numbers and the line under the search box.
- `public/_redirects` keeps old addresses working. Add to it when a page moves.

### Styles

- Colours and fonts are custom properties in `src/styles/tokens.css` (`menu-palette.css` for the section names, `chart-palette.css` for charts). Each colour has a light and a dark value through `light-dark()`. Don't write colours in components.
- Never use a dot (`·` or `•`) to separate things. Use space, or put them on separate lines.
- Styles for one component go in its own `<style>`. `global.css` and `prose.css` are in the `base` layer, so component styles win over them.

### Before finishing a change

Run `pnpm check`, `pnpm lint`, `pnpm format:check` and `pnpm build`.

---

## Blog Post Types

The blog supports three distinct post types, each with different purposes and formatting:

1. **Weblogs** - Links to external articles with commentary
2. **Devlogs** - Technical development updates and project notes
3. **Writings** - Long-form original essays and articles

The `type` field says which one a post is, and `section` says which part of the site it belongs to (see Sections). Both are required: the build fails without them.

---

## Weblogs

Weblogs are short posts that link to external articles, typically with minimal commentary. In the feed, the title links straight to the article and the date links to the post.

### Frontmatter Format

```yaml
---
author: Pete Setabandhu
pubDatetime: 2025-12-20T14:23:00-08:00
title: "Post title here"
slug: post-title-here
type: weblog
section: blog
featured: false
draft: false
description: via domain.com
---
```

### Required Components

**LinkCard Component** - Must include a LinkCard. The title leads to it. With several, the title leads to the post, and the links are listed under it by title:

```astro
<LinkCard url="https://example.com/article" />
```

The LinkCard:

- Is located in `src/components/post/LinkCard.astro`
- Takes a single `url` prop
- Shows a title, description and image that `pnpm linkcards` fetches. `pnpm build` runs it, so while writing a card shows just the site's name until you run it
- Displays a preview card on the post page. The feed shows the address instead
- Is extracted by `extractLinkCardUrls()` for feed display

### Optional Commentary

Weblogs can include commentary below the LinkCard using normal markdown text:

```astro
<LinkCard url="https://example.com/article" />

This is an interesting article about... I particularly liked the part where...
```

The commentary appears on the post page, in the feed and in the section's list of links.

### Description Pattern

The description field **must** follow the pattern:

```
description: via domain.com
```

Where `domain.com` is extracted from the URL (without `www.` prefix). Examples:

- `via jeffgeerling.com`
- `via about.fb.com`
- `via 404media.co`
- `via theguardian.com`
- `via an.dywa.ng`

---

## Devlogs

Devlogs are technical posts about development work, projects, and implementation details. They appear in the feed labelled "devlog", with their description.

### Frontmatter Format

```yaml
---
author: Pete Setabandhu
pubDatetime: 2025-12-20T14:23:00-08:00
title: "What I built today"
slug: what-i-built-today
type: devlog
section: software-engineering
featured: false
draft: false
description: Brief description of the devlog content
---
```

### Key Differences from Weblogs

- **type: devlog**
- **description** - Regular description text, NOT `via domain.com`
- **Content** - Can include code blocks, technical explanations, screenshots
- **No LinkCard** - Devlogs don't use LinkCard components

### Content Guidelines

- Include code examples with proper syntax highlighting
- Explain technical decisions and trade-offs
- Document project progress and milestones
- Share lessons learned and debugging experiences

---

## Writings

Writings are long-form original essays, research, and in-depth articles. They are the default post type.

### Frontmatter Format

```yaml
---
author: Pete Setabandhu
pubDatetime: 2025-12-20T14:23:00-08:00
modDatetime: 2025-12-21T10:30:00-08:00
title: "My Essay Title"
slug: my-essay-slug
type: writing
section: blog
featured: false
draft: false
description: A compelling summary of the essay that appears in the feed
---
```

### Key Characteristics

- **type: writing**
- **modDatetime** - Optional, for updated articles
- **description** - Regular description text, NOT `via domain.com`
- **Content** - Full essay content with headers, footnotes, citations
- **No LinkCard** - Writings don't use LinkCard components

### Content Guidelines

- Use proper markdown headers (`#`, `##`, etc.)
- Include footnotes for citations: `[^1]`, `[^2]`, etc.
- Add references section at the end
- Can include images, diagrams, and embedded content
- Academic papers can include `.bib` files in subdirectories

---

## Sections

Every post belongs to one section of the site, whatever its type:

```yaml
section: blog # or software-engineering, or ai-safety-fieldbuilding
```

- `blog` is for posts that are only in the blog.
- Every post appears in the blog. One in another section also appears on that section's page: writings and devlogs by title, weblogs in the list of links by month.
- The blog has no filter for sections. They are only found through their own pages.

---

## Common Frontmatter Fields

### Required Fields

- **author**: Always set to `Pete Setabandhu` (constant)
- **pubDatetime**: ISO 8601 format with timezone offset `-08:00` (PST)
  - Format: `YYYY-MM-DDTHH:MM:SS-08:00`
  - Times should be believable (not all at midnight)
  - Vary minutes (not always :00)
- **title**: The post title
- **slug**: Kebab-case version of the title for URLs
- **type**: `weblog`, `devlog`, or `writing`
- **section**: `blog`, `software-engineering` or `ai-safety-fieldbuilding` (see Sections)
- **description**: Varies by type (see above)

### Optional Fields

- **featured**: Boolean, `true` for highlighted posts. They show as "selected writings" above the feed, and the newest three under "blog" on the home page
- **draft**: Boolean, `true` to hide from production
- **modDatetime**: For updated articles (ISO 8601 format)
- **ogImage**: OpenGraph image (1200x630 minimum)
- **canonicalURL**: For cross-posted content

---

## File Naming and Location

All post types follow the same file structure:

```
src/content/blog/YYYY/MM/slug.mdx
```

Examples:

- `src/content/blog/2025/12/chile-salmon-farms.mdx` (weblog)
- `src/content/blog/2025/12/notes-on-gamma.mdx` (weblog)
- `src/content/blog/2024/12/scie113-term-paper/index.mdx` (writing with assets)

For posts with multiple assets (images, bib files, etc.), use a subdirectory:

```
src/content/blog/YYYY/MM/slug/
  ├── index.mdx
  ├── image1.png
  ├── references.bib
  └── diagram.svg
```

---

## Git Conventions

- **No Co-Authored-By trailers** — Do not add `Co-Authored-By` lines to commit messages.
