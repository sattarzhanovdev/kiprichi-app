# Apple style — справочник элементов для «Кирпичей»

> **Как пользоваться (обязательно).** Это справочник *элементов* в стиле Apple: типографика, ритм отступов,
> скругления, плоские поверхности, тихие контролы, иерархия заголовков. Когда просят сделать «в стиле Apple»,
> отсюда берутся только приёмы.
>
> **Цветовая гамма и фирменный стиль остаются нашими** (`mobile/src/theme/tokens.ts`, «DESIGN (1).md»):
> акцент ember `#E98936`, тёплый фон `#F4F1EC`, carbon `#15191E`, линии `#D4CEC6`. Синие цвета Apple
> (`#0066cc`, `#0071e3`), их серые и белые подложки ниже — только для понимания ролей: вместо них подставлять
> наши токены той же роли (Apple Blue → ember, Studio Mist → наш тёплый фон, Ink → наш ink/carbon).

---

# Apple — Style Reference
> foldable device in a white gallery. Center product renders as the visual event, with typography and blue controls kept deliberately quiet around it.

**Theme:** light

Apple treats the product page as a white gallery: enormous product photography occupies the center while compact black typography gives each claim a controlled, almost editorial weight. The page alternates seamless white storytelling sections with #f5f5f7 feature bands containing oversized #ffffff cards, using one saturated blue only for links and compact conversion controls. Rounded 28px media frames soften the hardware-led composition without turning the page into a card dashboard; nearly every surface stays flat and shadowless.

## Tokens — Colors (роли; у нас — свои значения)

| Name | Value | Role |
|------|-------|------|
| Gallery White | `#ffffff` | Primary canvas, feature-card surfaces |
| Studio Mist | `#f5f5f7` | Alternate section background, muted blocks |
| Paper Frost | `#fafafc` | Opened navigation surface, secondary pale fill |
| Hairline Silver | `#d6d6d6` | 1px dividers, restrained outlines |
| Control Gray | `#e6e6e8` | Disabled fills, subdued utility surfaces |
| Ink | `#1d1d1f` | Headlines, primary body copy, nav labels |
| Slate | `#707070` | Secondary copy, legal text |
| Steel | `#86868b` | Input outlines, inactive indicators |
| Apple Blue | `#0066cc` | Inline links, section links, text controls |
| Pricing Blue | `#0071e3` | Compact filled conversion controls |
| Launch Orange | `#b64400` | Small launch-status labels |

## Typography

**SF Pro Display** — product names, display headlines, section-level claims. Weights 400/500/600.
Sizes 19, 21, 24, 28, 40, 48, 80px. Tracking −1.2px at 80px; normal at 40px; +0.23px at 19–21px.

**SF Pro Text** — navigation, body, links, compact buttons, labels, footnotes. Weights 400/500/600.
Sizes 10, 12, 14, 17, 20, 26, 44px. Tracking −0.37px at 10px, −0.12px at 12px, −0.22px at 14px, −0.37px at 17px.
Consistently negative tracking keeps small text dense and Apple-specific.

| Role | Family | Weight | Size | Line Height | Letter Spacing |
|------|--------|--------|------|-------------|----------------|
| global-nav | SF Pro Text | 400 | 12px | 1 | -0.12px |
| compact-control | SF Pro Text | 400 | 12px | 1.33 | -0.12px |
| body-small | SF Pro Text | 400 | 14px | 1.29 | -0.224px |
| body | SF Pro Text | 400 | 17px | 1.47 | -0.374px |
| feature-copy | SF Pro Text | 400 | 17px | 1.24 | -0.374px |
| product-nav-title | SF Pro Display | 600 | 19px | 1.21 | 0.228px |
| product-kicker | SF Pro Display | 600 | 21px | 1 | 0.231px |
| feature-heading | SF Pro Display | 600 | 40px | 1 | 0px |
| hero-display | SF Pro Display | 600 | 80px | 1.05 | -1.2px |

## Spacing & Shapes

Base unit 4px, comfortable density. Scale: 4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 52, 64, 76, 80, 128, 144.
Layout: section gap 90px, card padding 28px, element gap 20px.

| Element | Radius |
|---------|--------|
| cards | 28px |
| links | 10px |
| pills | 36px |
| badges | 0px |
| images | 28px |
| inputs | 980px |
| buttons | 9999px |
| navigation | 20px |

Shadows: only 1px rings — `0 0 0 1px rgb(230,230,232)` and `0 0 0 1px rgb(134,134,139)`.

## Components

- **Global navigation** — 44px bar, compact 12px/400 links, unboxed controls; opened state on pale fill with 1px edge and blur(20px).
- **Local navigation** — title 19px/600, compact right-aligned pill controls; floated bar uses 20px radius and hairline boundary.
- **Outlined pill (secondary)** — transparent fill, ink text, 1px steel outline, full radius, 12px/400; never a colored fill.
- **Filled pill (conversion)** — accent fill, white 12px/400 text, −0.12px tracking, full radius; compact only.
- **Hero stage** — full-bleed, centered kicker 21px/600, then display statement; imagery directly below, no containing card.
- **Floating callout** — white 28px capsule, 14px/600 text, compact accent pill inside, no drop shadow.
- **Section anchor navigation** — horizontal 17px/500 labels, transparent background, no card or underline.
- **Highlights stage** — muted section background, large heading with a text link aligned opposite; white 28px-radius cards, no shadow.
- **Feature media card** — white, 28px radius, no border, no shadow; statement 24px/600 or 40px/600 above media; media may crop beyond edge.
- **Playback control** — translucent track, 36px radius, subdued glyphs, dots and pause grouped in a small pill.
- **Editorial block** — small kicker above a large left-aligned statement, then 17px/400 body with −0.374px tracking; image enters from the opposite side.
- **Rounded search input** — white fill, 1px outline, full radius, generous left padding.
- **Status label** — 12px/600 colored text, no pill background or border.

## Do's and Don'ts

### Do
- Plain canvas by default; muted band only for full-width feature sections and footer.
- Display statements 600 weight with tight negative tracking at large sizes.
- Body 17px/400 with −0.374px tracking; in-page nav 17px/500.
- 28px radius for feature cards and media; keep them shadowless.
- Accent fill only for compact conversion pills; accent text for inline/section links.
- Large section spacing (~90px on web), ~20px gaps between related elements.

### Don't
- No gradients — imagery supplies color and depth.
- No shadows on feature cards, editorial blocks or floating capsules.
- Don't shrink feature-card radius to 8/12px or square corners.
- Don't use the accent as a large background or universal filled button.
- Don't set hero headlines in 700 bold or loose tracking.
- No colored status pills — plain colored text.
- No dense boxed panels over imagery.

## Elevation & Surfaces

Separation comes from white against the muted surface, 28px corners and sparse 1px hairlines — not cast shadows.
Levels: 0 canvas/cards → 1 muted section band → 2 pale opened-nav layer → 3 subdued control fill.

## Imagery & Layout

Image-led, spacious; large media in 28px-radius frames or edge-free on the canvas. Compact top navigation,
centered hero (kicker, headline, media), muted highlights band with horizontally scrolling large cards,
then editorial sections pairing left-aligned text with oversized imagery. No visible grid lines or dense card stacks.
