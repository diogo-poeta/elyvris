# The Grid world

The Grid world is a place you walk into after signing in to the Grid (`website/play.html`). You have a body made of light, other members appear as their own figures, you can talk to whoever is near you, and your entries stand as monoliths in districts.

## What is in it

| Part | Where |
| --- | --- |
| The world: ground, sky, beacon, districts, monoliths, the Coating lab, figures, camera, controls, HUD, chat | `website/grid-world.js`, `website/grid-world.css` |
| Live presence: who is here, where they stand, what they say | `website/grid-presence.js` |
| The switch between World and Panels, and the door | `website/grid.js` |
| 3D engine: three.js 0.187.0 with its bloom passes, bundled into one file (MIT) | `website/vendor/three-grid.min.js`, `website/vendor/three-LICENSE.txt` |

The page's content security policy allows scripts from the site only, so three.js is served from the repository rather than a CDN.

## The places

The plaza is at the centre with the beacon. Four districts sit on a ring 52 m out: Reports (amber), Simulations (violet), Data (light) and Notes (pale violet). Each of your entries is a monolith in its district; walk up to one and press E (or tap the prompt) to open it in the panels. The Coating lab stands behind the plaza with its three agents; opening it scrolls to the lab panel.

## Controls

Desktop: W A S D or the arrow keys to walk, Shift to run, drag to look, Enter to talk, E to open. Phone: left thumb to walk, drag elsewhere to look, Talk to speak. The World / Panels button in the session bar switches between the world and the old panels at any time. Lock leaves the world and closes the live connection.

## Privacy

Entries are private as before. Other members see your figure, your name and what you say in the world, never your entries; your monoliths are drawn only on your own screen from your own data. Positions and messages travel over a private Supabase Realtime channel and are not stored anywhere: when everyone leaves, the world forgets them.

## Who may enter

`website/grid-config.js` has `openToMembers`. With `false` (the current setting) only the founder enters the world; members who sign in see the usual "not released" door. With `true`, every invited member may enter.

## Server setup for live presence

Live presence uses one private Realtime channel, `grid-world`, joined with the member's own login token. Supabase refuses private channels until there are policies on `realtime.messages`. Without them the world still works, alone: the HUD says "Live presence is not switched on for this Grid yet."

Run one of these in the Supabase SQL editor.

Every signed-in member (use this when `openToMembers` is `true`):

```sql
create policy "grid world: members listen"
on realtime.messages for select to authenticated
using ((select realtime.topic()) = 'grid-world' and realtime.messages.extension in ('broadcast', 'presence'));

create policy "grid world: members speak"
on realtime.messages for insert to authenticated
with check ((select realtime.topic()) = 'grid-world' and realtime.messages.extension in ('broadcast', 'presence'));
```

Founder only (matches `openToMembers: false`; relies on the existing `public.grid_is_admin()` function):

```sql
create policy "grid world: founder listens"
on realtime.messages for select to authenticated
using ((select realtime.topic()) = 'grid-world' and realtime.messages.extension in ('broadcast', 'presence') and public.grid_is_admin());

create policy "grid world: founder speaks"
on realtime.messages for insert to authenticated
with check ((select realtime.topic()) = 'grid-world' and realtime.messages.extension in ('broadcast', 'presence') and public.grid_is_admin());
```

To move from founder only to members, drop the two founder policies and create the two member policies. In the dashboard, Realtime settings, turning off "Allow public access" makes Realtime refuse every channel that is not private.

Assumption: accounts in this Supabase project exist only through Grid invites, so `authenticated` means "invited member". If open sign-up is ever enabled, the member policies above would let any signed-up account in.

## Messages

All on the `grid-world` channel, checked and clamped on arrival (numbers stay numbers within the world, text is at most 200 characters with control characters removed, names keep letters, digits, `.`, `-` and `_`).

| Event | Payload | When |
| --- | --- | --- |
| presence track | `{ id, name, hue }` | on joining |
| broadcast `move` | `{ id, x, z, ry, v }` | about 8 a second while moving, and when someone arrives |
| broadcast `say` | `{ id, text, x, z }` | when you talk; heard within 30 m |
| broadcast `hello` | `{ id }` | a newcomer asks everyone where they are |

## Later

The scene is built so WebXR can be added: the camera rig and the figure are separate, and nothing in the HUD is drawn into the 3D scene. Voice is not in this version.

## Testing

Tested in headless Chromium (SwiftShader) against a local stand-in for Supabase auth, REST and Realtime with three walking members: desktop 1440 × 900 and 1280 × 800, phone 390 × 844 with touch. Not tested on Safari, Firefox or a real phone GPU.
