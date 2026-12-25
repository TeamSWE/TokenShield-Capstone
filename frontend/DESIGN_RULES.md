# Kella | ኬላ Frontend Design Rules

Standards for keeping all UI in `frontend/src/` sharp, restrained, and free of generic AI-template patterns (inspired by Stripe Docs, Linear, and Raycast). Every PR touching `frontend/src/` must satisfy all 20 rules below.

| # | Banned Pattern | Never Use | Use Instead |
| :---: | :--- | :--- | :--- |
| 1 | Arrows on every button | Unnecessary `→` / `<ArrowRight />` on CTAs and links | Clean text labels; reserve directional icons strictly for pagination/navigation |
| 2 | Little dots between words | Decorative middots (`·`, `•`) separating metadata/nav/badges | Clean spacing, slashes (`/`), pipes (`|`), tabular columns, or line breaks |
| 3 | Overusing eyebrows | Stacked uppercase micro-eyebrow labels above every heading | Let clear, direct headings carry hierarchy on their own |
| 4 | Cream backgrounds | Cream, beige, or off-white editorial backgrounds | True dark surfaces (`#09090B` canvas, `#111114` surface, `#18181B` elevated) |
| 5 | One italic word in headline | Single italicized emphasis words (`<em>`, `italic`) inside headings | Uniform font weight and clean color/contrast hierarchy |
| 6 | Sparkle icons | `<Sparkles />`, `<Sparkle />`, or magic-wand AI cliché icons | Concrete functional icons (shield, key, database, terminal) or plain text |
| 7 | Everything in a card | Wrapping every paragraph, stat, and list in nested bordered boxes | Open typography, whitespace, clean table rows, and subtle hairlines |
| 8 | The word `"quiet"` | `"quiet"` / `"quietly"` in UI copy | Direct, concrete engineering language |
| 9 | Numbered sections | Decorative `01 / 02 / 03` section prefixes | Descriptive headings (keep numbered steps only inside real tutorials/pipelines) |
| 10 | Pulsing green dots | `animate-pulse` / `animate-ping` glowing status dots | Calm, static status indicators or clear text labels (`Healthy`, `Online`, `Closed`) |
| 11 | Blurry glows behind hero | Oversized `blur-3xl` radial glow blobs behind hero or CTA banners | Crisp layout, contrast, and the real hero video |
| 12 | Instrument Serif | `Instrument Serif` or decorative editorial serif display fonts | Clean sans (`Inter`) + mono (`JetBrains Mono`) |
| 13 | Colored left borders | `border-l-2` / `border-l-4` accent stripes on cards or callouts | Subtle backgrounds, typography, or small inline status tags |
| 14 | Three icon cards in a row | Generic symmetric 3-column icon-box grids | Open typographic grids, tables, side-by-side splits, or interactive previews |
| 15 | Pills above the headline | Floating rounded announcement/category pills above hero/section headings | Direct headings or inline metadata |
| 16 | The word `"real"` | Filler uses of `"real"` / `"real-time"` / `"really"` | Exact concrete wording (`"live telemetry"`, `"measured"`, `"production"`) |
| 17 | Made-up stats | Fabricated/placeholder numbers presented as fact | Verified metrics only (`$47,200` loop post-mortem, `60%` 429 failures, `~18%` exact baseline) or live API data; label samples clearly (`"Sample data — connect backend"`) |
| 18 | Two-word sentences | Choppy dramatic fragments (`"Ship faster."`, `"Zero guesswork."`) | Clear, natural, complete technical sentences |
| 19 | Sections fading on scroll | `whileInView={{ opacity: 0 -> 1 }}` scroll-fade animations on text/sections | Immediately legible content on scroll; reserve motion for tabs, modals, drawers, and interactive controls |
| 20 | Dithering | CSS noise, grain overlays, SVG `feTurbulence` filters, stippled textures | Clean solid/translucent dark surfaces |
