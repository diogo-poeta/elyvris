# Elyvris design

Three words: **immersive, clean, simple.**

## Idea

The site is a dark optical bench. Every page is the same night stage (`--void`), and one beam of amber light (`--beam`) runs through it, as it runs through the mark. Violet (`--violet`) is the colour of the layers the light passes through. Nothing else competes: no third accent, no neon, no gradients as decoration.

Immersion comes from the stage and from motion that means something (light moving, layers settling), not from ornaments. Clean comes from fewer boxes, fewer borders, more space. Simple comes from one header, one footer, one button style, one type system on every page.

## Rules

1. **Load `theme.css` first, then the page stylesheet.** Page CSS uses only the tokens in `theme.css`. No new hex colours in page CSS except for data (plot series, field colour maps, material colours), which keep their meaning.
2. **Colour.** Background `--void`. Panels `--surface` with a 1px `--line` border, no shadows except on floating dialogs. Amber is for the single primary action on a screen and for "light" in illustrations. Violet is for selection, structure and secondary emphasis. Text: `--text`, `--text-2`, `--muted`.
3. **Type.** `--display` (serif) for page and section titles only. `--sans` for everything readable. `--mono` for numbers, units, code and small labels (eyebrows). Body 16px, line height 1.6. Titles are sentence case; eyebrows are the only uppercase.
4. **Shape.** Panels `--radius` (14px), inputs and small controls `--radius-sm` (8px), buttons and nav pills 999px.
5. **Space.** Generous. Sections 96px apart on desktop, 64px on phones. A screen has one focus.
6. **Motion.** `--ease`, 180ms for controls, 600ms for entrances. Use `.reveal` (from `theme.js`) for scroll entrances. Everything respects `prefers-reduced-motion`.
7. **Header and footer** are the same on every page (markup below). The current page has `aria-current="page"`. Grid, the full-screen page, uses the same header with the `is-overlay` class.
8. **Accessibility.** Text contrast at least 4.5:1 on its surface. Visible focus (`:focus-visible`, amber ring). Pages work at 320px with no horizontal scroll.
9. **Constraints.** The Content-Security-Policy allows only same-origin scripts and fonts: no inline `<script>`, no web fonts from other hosts. Keep every element `id` that scripts or tests use.

## Header

```html
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="./" aria-label="Elyvris home"><img src="assets/brand/elyvris-mark-light.svg" width="26" height="28" alt=""><span class="brand-name">Elyvris</span></a>
    <nav aria-label="Main navigation">
      <a href="studio.html">Studio</a>
      <a href="atlas.html">Atlas</a>
      <a href="research.html">Research</a>
      <a href="play.html">Grid</a>
    </nav>
  </div>
</header>
```

## Footer

The `.foot` markup from `index.html`, unchanged; `theme.css` styles it.

## Tokens

See the top of `website/theme.css`.
