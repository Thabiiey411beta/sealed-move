#!/usr/bin/env python3
"""Author Sealed Miner sprite masters as detailed SVG, rasterize to PNG.

Newton's hard rule: no primitive canvas-shape entities. Every game entity
is a preloaded PixiJS Sprite; these hand-authored SVG masters (gradients,
shading, texture) are rasterized at 2x to public/sprites/*.png and loaded
as textures with anchors/tints. Re-run after editing art:
  python3 scripts/make-sprites.py   (needs playwright chromium in /tmp/pwenv)
"""
import math
import os
import random

ROOT = os.path.join(os.path.dirname(__file__), "..")
SRC = os.path.join(ROOT, "src/game/sprites-src")
OUT = os.path.join(ROOT, "public/sprites")
os.makedirs(SRC, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
random.seed(411)

SPRITES = {}


def sprite(name, w, h, body, defs=""):
    SPRITES[name] = (w, h, f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>')


def stars(w, h, n, seed=1):
    r = random.Random(seed)
    return "".join(
        f'<circle cx="{r.uniform(0,w):.0f}" cy="{r.uniform(0,h*0.62):.0f}" r="{r.choice([1,1,1.4,2]):.1f}" fill="#e6eeff" opacity="{r.uniform(.35,.95):.2f}"/>'
        for _ in range(n))


# ---------------- sky / surface backdrop ----------------
ridge1 = "M0,220 L0,168 " + " ".join(
    f"L{x},{168-abs(math.sin(x*0.008+2.1))*46-random.Random(x).uniform(0,18):.0f}" for x in range(0, 1601, 60)) + " L1600,220 Z"
ridge2 = "M0,220 L0,190 " + " ".join(
    f"L{x},{190-abs(math.sin(x*0.011+5.7))*30-random.Random(x+9).uniform(0,12):.0f}" for x in range(0, 1601, 60)) + " L1600,220 Z"
grass = "".join(
    f'<path d="M{x},220 q2,-9 5,-12" stroke="#3f7d5c" stroke-width="2" fill="none" opacity=".7"/>'
    for x in range(6, 1600, 34))
sprite("sky", 1600, 220, f"""
<rect width="1600" height="220" fill="url(#skyG)"/>
{stars(1600,220,150,3)}
<circle cx="1050" cy="58" r="62" fill="url(#moonHalo)"/>
<circle cx="1050" cy="58" r="21" fill="#eef1ff"/>
<circle cx="1043" cy="51" r="4.6" fill="#b4bee1" opacity=".6"/>
<circle cx="1058" cy="66" r="3.4" fill="#b4bee1" opacity=".55"/>
<path d="{ridge1}" fill="#262248" opacity=".78"/>
<path d="{ridge2}" fill="#181630" opacity=".95"/>
<rect y="196" width="1600" height="24" fill="url(#groundG)"/>
{grass}
""", """
<linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#0a0e24"/><stop offset=".55" stop-color="#1b1f42"/>
<stop offset=".85" stop-color="#3d2a52"/><stop offset="1" stop-color="#5a3550"/></linearGradient>
<radialGradient id="moonHalo"><stop offset="0" stop-color="#f0f4ff" stop-opacity=".5"/>
<stop offset=".4" stop-color="#c8d2ff" stop-opacity=".14"/><stop offset="1" stop-color="#c8d2ff" stop-opacity="0"/></radialGradient>
<linearGradient id="groundG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#2c4a3a"/><stop offset="1" stop-color="#14241b"/></linearGradient>
""")

# ---------------- warehouse ----------------
planks = "".join(f'<line x1="{30+i*54}" y1="86" x2="{30+i*54}" y2="216" stroke="#000" stroke-opacity=".32" stroke-width="2"/>' for i in range(6))
windows = "".join(f'''
<rect x="{48+i*104}" y="108" width="58" height="42" rx="5" fill="url(#winG)" stroke="#281808" stroke-width="3"/>
<line x1="{77+i*104}" y1="108" x2="{77+i*104}" y2="150" stroke="#281808" stroke-width="3"/>
<line x1="{48+i*104}" y1="129" x2="{106+i*104}" y2="129" stroke="#281808" stroke-width="3"/>''' for i in range(3))
sprite("warehouse", 380, 230, f"""
<ellipse cx="190" cy="222" rx="178" ry="9" fill="#000" opacity=".42"/>
<rect x="26" y="84" width="328" height="134" fill="url(#whBody)"/>
{planks}
<path d="M8,88 L190,22 L372,88 L348,88 L190,38 L32,88 Z" fill="url(#roofG)"/>
<path d="M8,88 L190,22 L372,88" fill="none" stroke="#e879f9" stroke-opacity=".4" stroke-width="3"/>
<rect x="150" y="40" width="80" height="10" rx="5" fill="#232b3e"/>
{windows}
<rect x="152" y="164" width="76" height="54" fill="#1d1005"/>
<path d="M152,164 h76 M152,182 h76 M152,200 h76" stroke="#4a3016" stroke-width="3"/>
<rect x="216" y="188" width="7" height="7" rx="3" fill="#f5c542"/>
<text x="190" y="104" text-anchor="middle" font-family="monospace" font-size="15" letter-spacing="3" fill="#ffcd6e">SEALED WAREHOUSE</text>
""", """
<linearGradient id="whBody" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#5f4027"/><stop offset="1" stop-color="#38240f"/></linearGradient>
<linearGradient id="roofG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#39415c"/><stop offset="1" stop-color="#171c2a"/></linearGradient>
<linearGradient id="winG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#ffe2a0"/><stop offset="1" stop-color="#f0a83e"/></linearGradient>
""")

# ---------------- truck ----------------
sacks = "".join(f'<circle cx="{42+i*34}" cy="{58-(i%2)*9}" r="19" fill="url(#sackG)" stroke="#8a5f10" stroke-width="2"/>' for i in range(4))
sprite("truck", 250, 140, f"""
<ellipse cx="122" cy="130" rx="112" ry="9" fill="#000" opacity=".42"/>
{sacks}
<rect x="14" y="62" width="142" height="48" rx="8" fill="url(#bedG)" stroke="#141a28" stroke-width="3"/>
<path d="M14,78 h142 M14,94 h142" stroke="#000" stroke-opacity=".3" stroke-width="3"/>
<path d="M156,110 v-34 q0,-8 9,-8 h34 l26,24 q5,5 5,12 v6 Z" fill="url(#cabG)" stroke="#141a28" stroke-width="3"/>
<path d="M168,76 h28 l20,19 h-48 Z" fill="#a0dcff" opacity=".9"/>
<rect x="156" y="100" width="74" height="10" fill="#232b3e"/>
<circle cx="52" cy="114" r="19" fill="#0c0e14"/><circle cx="52" cy="114" r="8" fill="#5a657f"/><circle cx="52" cy="114" r="3.4" fill="#c8d2e8"/>
<circle cx="192" cy="114" r="19" fill="#0c0e14"/><circle cx="192" cy="114" r="8" fill="#5a657f"/><circle cx="192" cy="114" r="3.4" fill="#c8d2e8"/>
<circle cx="228" cy="98" r="5" fill="#fff3c4"/>
""", """
<radialGradient id="sackG" cx=".35" cy=".3" r=".85">
<stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#c98a1b"/></radialGradient>
<linearGradient id="bedG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#4a5878"/><stop offset="1" stop-color="#28324a"/></linearGradient>
<linearGradient id="cabG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#5a6a90"/><stop offset="1" stop-color="#2e3850"/></linearGradient>
""")

# ---------------- headframe ----------------
braces = ""
for i in range(1, 5):
    f = i / 5
    lx, rx, y = 18 + (110 - 18) * f, 202 + (110 - 202) * f, 292 + (42 - 292) * f
    braces += f'<line x1="{lx:.0f}" y1="{y:.0f}" x2="{rx:.0f}" y2="{y:.0f}" stroke="#be965f" stroke-opacity=".75" stroke-width="5"/>'
    f2 = (i - 1) / 5
    lx2, y2 = 18 + (110 - 18) * f2, 292 + (42 - 292) * f2
    braces += f'<line x1="{lx2:.0f}" y1="{y2:.0f}" x2="{rx:.0f}" y2="{y:.0f}" stroke="#be965f" stroke-opacity=".5" stroke-width="4"/>'
spokes = "".join(
    f'<line x1="{110-math.cos(a)*30:.0f}" y1="{52-math.sin(a)*30:.0f}" x2="{110+math.cos(a)*30:.0f}" y2="{52+math.sin(a)*30:.0f}" stroke="#d8b36a" stroke-width="6"/>'
    for a in [i * math.pi / 4 for i in range(4)])
sprite("headframe", 220, 300, f"""
<line x1="18" y1="292" x2="110" y2="42" stroke="#9a7b4f" stroke-width="11" stroke-linecap="round"/>
<line x1="202" y1="292" x2="110" y2="42" stroke="#9a7b4f" stroke-width="11" stroke-linecap="round"/>
{braces}
<circle cx="110" cy="52" r="33" fill="#141926" stroke="#d8b36a" stroke-width="8"/>
{spokes}
<circle cx="110" cy="52" r="9" fill="#ffe9a8"/>
<rect x="4" y="288" width="34" height="10" rx="4" fill="#4a3520"/>
<rect x="182" y="288" width="34" height="10" rx="4" fill="#4a3520"/>
""")

# ---------------- rock backdrop ----------------
r = random.Random(7)
speckles = "".join(
    f'<rect x="{r.uniform(0,1196):.0f}" y="{r.uniform(0,896):.0f}" width="{r.uniform(2,7):.0f}" height="{r.uniform(2,4):.0f}" fill="#ffdcAA" opacity="{r.uniform(.04,.13):.2f}"/>'
    for _ in range(420))
strata = ""
for i in range(7):
    y = i * 129
    pts = " ".join(f"L{x},{y+math.sin(x*0.01+i*1.7)*7:.0f}" for x in range(0, 1201, 80))
    strata += f'<path d="M0,{y} {pts} L1200,{y+129} L0,{y+129} Z" fill="{"#ffd6a0" if i%2==0 else "#000"}" opacity="{"0.035" if i%2==0 else "0.18"}"/>'
veins = ""
for i in range(34):
    x, y = r.uniform(10, 1190), r.uniform(10, 890)
    veins += f'<path d="M{x:.0f},{y:.0f} l{r.uniform(14,44):.0f},{r.uniform(-9,9):.0f}" stroke="#f5c542" stroke-width="3" stroke-linecap="round" opacity="{r.uniform(.14,.4):.2f}"/>'
sprite("rock", 1200, 900, f"""
<rect width="1200" height="900" fill="url(#rockG)"/>
{strata}{speckles}{veins}
""", """
<linearGradient id="rockG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#2a1d12"/><stop offset=".35" stop-color="#1d140d"/>
<stop offset=".7" stop-color="#130d09"/><stop offset="1" stop-color="#0a0705"/></linearGradient>
""")

# ---------------- shaft + elevator car ----------------
ties = "".join(f'<rect x="8" y="{30+i*58}" width="104" height="9" fill="#785f3c" opacity=".55"/>' for i in range(15))
lamps = "".join(f'<circle cx="98" cy="{70+i*124}" r="6" fill="#ffe9a8"/><circle cx="98" cy="{70+i*124}" r="15" fill="#ffdc8c" opacity=".22"/>' for i in range(7))
sprite("shaft", 120, 900, f"""
<rect width="120" height="900" fill="url(#shaftG)"/>
<rect x="0" width="120" height="900" fill="url(#sealG)"/>
{ties}
<rect x="13" width="5" height="900" fill="#96a5c3" opacity=".45"/>
<rect x="102" width="5" height="900" fill="#96a5c3" opacity=".45"/>
{lamps}
""", """
<linearGradient id="shaftG" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#05070c"/><stop offset=".5" stop-color="#10141f"/><stop offset="1" stop-color="#05070c"/></linearGradient>
<linearGradient id="sealG" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#c084fc" stop-opacity="0"/><stop offset=".5" stop-color="#c084fc" stop-opacity=".14"/>
<stop offset="1" stop-color="#c084fc" stop-opacity="0"/></linearGradient>
""")

bars = "".join(f'<line x1="{18+i*18}" y1="10" x2="{18+i*18}" y2="104" stroke="#d8b36a" stroke-opacity=".5" stroke-width="4"/>' for i in range(4))
ore = "".join(f'<circle cx="{24+i*14}" cy="{92-(i%2)*8}" r="9" fill="{"#f5c542" if i%2 else "#d99a26"}"/>' for i in range(5))
sprite("elevator-car", 96, 116, f"""
<rect x="4" y="6" width="88" height="104" rx="9" fill="url(#carG)" stroke="#d8b36a" stroke-width="5"/>
{bars}{ore}
<rect x="4" y="6" width="88" height="16" rx="8" fill="#5a4632"/>
<circle cx="48" cy="14" r="5.5" fill="#ffe9a8"/>
""", """
<linearGradient id="carG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#4a3520"/><stop offset="1" stop-color="#2b1d0e"/></linearGradient>
""")

# ---------------- floor backdrops (900x150) ----------------
def tunnel_base(color, inner):
    return f"""
<rect x="3" y="3" width="894" height="144" rx="20" fill="url(#cavG)"/>
<ellipse cx="560" cy="80" rx="430" ry="86" fill="{color}" opacity=".13"/>
{inner}
<path d="M14,140 h872" stroke="#aab4cd" stroke-opacity=".34" stroke-width="4"/>
{''.join(f'<rect x="{26+i*52}" y="141" width="26" height="5" fill="#785a37" opacity=".55"/>' for i in range(17))}
<rect x="3" y="3" width="894" height="144" rx="20" fill="none" stroke="{color}" stroke-opacity=".55" stroke-width="4"/>
""", """
<linearGradient id="cavG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#0d0f16"/><stop offset=".75" stop-color="#141019"/><stop offset="1" stop-color="#1c1420"/></linearGradient>
"""

# pick: timber sets, lanterns, gold seam
timber = "".join(f'<rect x="{120+i*210}" y="10" width="15" height="134" fill="#7a542e"/><rect x="{98+i*210}" y="8" width="60" height="14" fill="#8a6238"/>' for i in range(4))
lanterns = "".join(f'''
<line x1="{250+i*230}" y1="4" x2="{250+i*230}" y2="38" stroke="#c8b496" stroke-opacity=".6" stroke-width="3"/>
<path d="M{250+i*230},40 L{196+i*230},144 L{304+i*230},144 Z" fill="#ffcd6e" opacity=".10"/>
<circle cx="{250+i*230}" cy="44" r="9" fill="#ffd98a"/><circle cx="{250+i*230}" cy="44" r="19" fill="#ffcd6e" opacity=".22"/>''' for i in range(3))
seam = "M330,74 " + " ".join(f"L{330+x},{74+math.sin(x*0.02)*13:.0f}" for x in range(0, 561, 40))
body, defs = tunnel_base("#c98a4b", timber + lanterns +
    f'<path d="{seam}" fill="none" stroke="#f5c542" stroke-opacity=".55" stroke-width="6" stroke-linecap="round"/>')
sprite("floor-pick", 900, 150, body, defs)


def racks(color, seed):
    r = random.Random(seed)
    out = ""
    for i in range(7):
        x = 350 + i * 76
        leds = "".join(
            f'<rect x="{x+9+r.uniform(0,44):.0f}" y="{24+r.uniform(0,92):.0f}" width="6" height="6" fill="{color}" opacity="{r.uniform(.35,1):.2f}"/>'
            for _ in range(16))
        out += f'''
<rect x="{x}" y="20" width="62" height="118" rx="8" fill="url(#rackG)" stroke="{color}" stroke-opacity=".4" stroke-width="3"/>
{leds}
<circle cx="{x+31}" cy="118" r="13" fill="none" stroke="{color}" stroke-opacity=".45" stroke-width="4"/>
<path d="M{x+20},118 h22 M{x+31},107 v22" stroke="{color}" stroke-opacity=".45" stroke-width="4"/>'''
    return out


rack_defs = """
<linearGradient id="cavG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#0d0f16"/><stop offset=".75" stop-color="#141019"/><stop offset="1" stop-color="#1c1420"/></linearGradient>
<linearGradient id="rackG" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#151b2a"/><stop offset=".5" stop-color="#1e2740"/><stop offset="1" stop-color="#121826"/></linearGradient>
"""
body, _ = tunnel_base("#5cc8ff", racks("#5cc8ff", 5))
sprite("floor-gpu", 900, 150, body, rack_defs)
body, _ = tunnel_base("#7c5cff", racks("#a78bfa", 9))
sprite("floor-dc", 900, 150, body, rack_defs)

# asic heat blocks
blocks = ""
for i in range(6):
    x = 360 + i * 88
    blocks += f'''
<rect x="{x}" y="28" width="72" height="106" rx="9" fill="#1d1611" stroke="#ff9f5c" stroke-opacity=".45" stroke-width="3"/>
<ellipse cx="{x+36}" cy="80" rx="34" ry="42" fill="#ff963c" opacity=".30"/>
<rect x="{x+11}" y="76" width="50" height="8" rx="4" fill="#ffbe6e"/>
<path d="M{x+18},118 h36 M{x+18},46 h36" stroke="#ff9f5c" stroke-opacity=".4" stroke-width="4"/>'''
body, defs = tunnel_base("#ff9f5c", blocks)
sprite("floor-asic", 900, 150, body, defs)

# solar panels + sun shaft
panels = ""
for i in range(5):
    x = 370 + i * 104
    panels += f'''
<g transform="translate({x+44},104) skewX(-18) scale(1,.62)">
<rect x="-44" y="-40" width="88" height="80" fill="url(#panelG)" stroke="#aad7ff" stroke-opacity=".55" stroke-width="3"/>
<path d="M-22,-40 v80 M0,-40 v80 M22,-40 v80 M-44,0 h88" stroke="#aad7ff" stroke-opacity=".4" stroke-width="3"/>
<rect x="-44" y="-40" width="88" height="24" fill="#fff0be" opacity=".20"/>
</g>
<rect x="{x+40}" y="118" width="9" height="22" fill="#3a4358"/>'''
body, defs = tunnel_base("#ffd60a",
    '<path d="M470,4 L590,4 L760,146 L560,146 Z" fill="#ffe18c" opacity=".13"/>' + panels)
sprite("floor-solar", 900, 150, body, defs + """
<linearGradient id="panelG" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#274a7c"/><stop offset=".5" stop-color="#3d6fb4"/><stop offset="1" stop-color="#1d3860"/></linearGradient>
""")

# quantum rings
rings = ""
for i in range(3):
    cx = 470 + i * 170
    rings += f'''
<ellipse cx="{cx}" cy="76" rx="58" ry="25" fill="none" stroke="#2ee6a8" stroke-opacity=".8" stroke-width="5"/>
<ellipse cx="{cx}" cy="76" rx="46" ry="20" fill="none" stroke="#2ee6a8" stroke-opacity=".55" stroke-width="4" transform="rotate(28 {cx} 76)"/>
<ellipse cx="{cx}" cy="76" rx="46" ry="20" fill="none" stroke="#2ee6a8" stroke-opacity=".4" stroke-width="4" transform="rotate(-28 {cx} 76)"/>
<circle cx="{cx}" cy="76" r="26" fill="#2ee6a8" opacity=".22"/>
<circle cx="{cx}" cy="76" r="9" fill="#eafff5"/>
<rect x="{cx-26}" y="126" width="52" height="13" rx="4" fill="#26324a"/>'''
body, defs = tunnel_base("#2ee6a8", rings)
sprite("floor-quantum", 900, 150, body, defs)

# orbital dish + satellite
body, defs = tunnel_base("#ff7ad9", """
<g transform="translate(560,104)">
<rect x="-5" y="6" width="10" height="34" fill="#8b96b0"/>
<g transform="rotate(-34)">
<path d="M-52,0 A52,52 0 0 0 52,0 Z" fill="#39415a" stroke="#ff7ad9" stroke-opacity=".85" stroke-width="4"/>
<line x1="0" y1="0" x2="0" y2="38" stroke="#ff7ad9" stroke-width="4"/>
<circle cx="0" cy="40" r="7" fill="#ffd7f2"/>
</g></g>
<path d="M610,52 a60,60 0 0 1 42,34" fill="none" stroke="#ff7ad9" stroke-opacity=".6" stroke-width="5" stroke-linecap="round"/>
<path d="M628,34 a88,88 0 0 1 60,50" fill="none" stroke="#ff7ad9" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
<g transform="translate(790,42)">
<rect x="-42" y="-8" width="30" height="16" fill="#2c4a7c" stroke="#7db4e8" stroke-width="2"/>
<rect x="12" y="-8" width="30" height="16" fill="#2c4a7c" stroke="#7db4e8" stroke-width="2"/>
<rect x="-13" y="-11" width="26" height="22" rx="5" fill="#aeb9d4"/>
<circle r="5" fill="#ff7ad9"/>
</g>
""")
sprite("floor-orbital", 900, 150, body, defs)

# locked tunnel: fog, rock teeth, glints
teeth = "".join(
    f'<path d="M{60+i*96},6 L{92+i*96},{34+random.Random(i*3).uniform(0,44):.0f} L{124+i*96},6 Z" fill="#060609" opacity=".6"/>'
    for i in range(9))
glints = "".join(
    f'<rect x="{random.Random(i*7).uniform(40,850):.0f}" y="{random.Random(i*11).uniform(30,120):.0f}" width="13" height="4" rx="2" fill="#f5c542" opacity="{random.Random(i).uniform(.15,.4):.2f}"/>'
    for i in range(9))
sprite("tunnel-locked", 900, 150, f"""
<rect x="3" y="3" width="894" height="144" rx="20" fill="url(#lockG)"/>
{teeth}{glints}
<rect x="3" y="3" width="894" height="144" rx="20" fill="url(#fogG)"/>
<rect x="3" y="3" width="894" height="144" rx="20" fill="none" stroke="#ffffff" stroke-opacity=".1" stroke-width="3"/>
""", """
<linearGradient id="lockG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#0a0a0e"/><stop offset="1" stop-color="#100d0c"/></linearGradient>
<linearGradient id="fogG" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#10121c" stop-opacity=".25"/><stop offset=".5" stop-color="#10121c" stop-opacity=".62"/>
<stop offset="1" stop-color="#10121c" stop-opacity=".3"/></linearGradient>
""")

# ---------------- cart ----------------
sprite("cart", 110, 76, """
<ellipse cx="55" cy="70" rx="48" ry="6" fill="#000" opacity=".45"/>
<circle cx="30" cy="26" r="13" fill="#f5c542"/><circle cx="55" cy="19" r="15" fill="#e0a83a"/>
<circle cx="80" cy="26" r="13" fill="#f5c542"/>
<path d="M8,32 h94 L88,62 H22 Z" fill="url(#cartG)" stroke="#d8b36a" stroke-opacity=".65" stroke-width="3"/>
<path d="M14,46 h82" stroke="#000" stroke-opacity=".3" stroke-width="3"/>
<circle cx="32" cy="66" r="9" fill="#14161f"/><circle cx="32" cy="66" r="3.6" fill="#8b96b0"/>
<circle cx="78" cy="66" r="9" fill="#14161f"/><circle cx="78" cy="66" r="3.6" fill="#8b96b0"/>
""", """
<linearGradient id="cartG" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#6e4a2a"/><stop offset="1" stop-color="#402a14"/></linearGradient>
""")

# ---------------- miners (two walk poses, three overall colours) ----------------
def miner(pose, overall, skin):
    # pose 0: stride A + pick raised; pose 1: stride B + pick struck
    leg_a = "M45,86 L30,118" if pose == 0 else "M45,86 L58,118"
    leg_b = "M45,86 L60,118" if pose == 0 else "M45,86 L32,118"
    boot_a = (24, 116) if pose == 0 else (52, 116)
    boot_b = (54, 116) if pose == 0 else (26, 116)
    hand = (72, 52) if pose == 0 else (76, 74)
    pick = (f'<line x1="{hand[0]-8}" y1="{hand[1]+12}" x2="{hand[0]+16}" y2="{hand[1]-20}" stroke="#a8731a" stroke-width="6" stroke-linecap="round"/>'
            f'<path d="M{hand[0]+2},{hand[1]-26} a24,24 0 0 1 26,14" fill="none" stroke="#cfd8ec" stroke-width="6" stroke-linecap="round"/>')
    return f"""
<ellipse cx="48" cy="124" rx="30" ry="6" fill="#000" opacity=".42"/>
<path d="{leg_a}" stroke="#2c3247" stroke-width="13" stroke-linecap="round"/>
<path d="{leg_b}" stroke="#232839" stroke-width="13" stroke-linecap="round"/>
<rect x="{boot_a[0]}" y="{boot_a[1]}" width="19" height="9" rx="4" fill="#14161f"/>
<rect x="{boot_b[0]}" y="{boot_b[1]}" width="19" height="9" rx="4" fill="#14161f"/>
<path d="M38,58 q-12,10 -14,26" stroke="{skin}" stroke-width="11" fill="none" stroke-linecap="round"/>
<rect x="30" y="50" width="34" height="42" rx="11" fill="{overall}"/>
<rect x="30" y="50" width="34" height="42" rx="11" fill="url(#shadeG)"/>
<rect x="30" y="70" width="34" height="7" fill="#fff" opacity=".3"/>
<rect x="42" y="50" width="9" height="42" fill="#000" opacity=".18"/>
<path d="M60,58 q10,4 {hand[0]-60},{hand[1]-58}" stroke="{skin}" stroke-width="11" fill="none" stroke-linecap="round"/>
{pick}
<circle cx="48" cy="36" r="17" fill="{skin}"/>
<circle cx="54" cy="37" r="2.6" fill="#17100a"/>
<path d="M30,33 a18,18 0 0 1 36,0 Z" fill="#f5c542"/>
<rect x="26" y="31" width="44" height="7" rx="3.5" fill="#e0a83a"/>
<circle cx="62" cy="27" r="6" fill="#fff7d6"/>
<circle cx="62" cy="27" r="12" fill="#ffe9a8" opacity=".3"/>
"""

shade = """
<linearGradient id="shadeG" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/>
<stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
"""
for name, overall, skin in [("miner-a", "#c98a4b", "#8a5a3b"), ("miner-b", "#3d7ca6", "#6e4525"), ("miner-c", "#7c4a9e", "#4a2e1a")]:
    sprite(name, 110, 132, miner(0, overall, skin), shade)
    sprite(name + "2", 110, 132, miner(1, overall, skin), shade)

# ---------------- small sprites ----------------
sprite("coin", 72, 72, """
<circle cx="36" cy="36" r="31" fill="url(#coinG)" stroke="#8a5f10" stroke-width="4"/>
<circle cx="36" cy="36" r="21" fill="none" stroke="#a8731a" stroke-width="3.4" stroke-dasharray="7 6"/>
<path d="M36,24 v24 M44,29 c-2,-2.6 -4.8,-4 -8,-4 c-4.4,0 -7.4,2.4 -7.4,5.8 c0,8 15.4,4.4 15.4,10.8 c0,3.4 -3.4,5.8 -8,5.8 c-3.4,0 -6.4,-1.5 -8.2,-4" fill="none" stroke="#7c5510" stroke-width="4.6" stroke-linecap="round"/>
""", """
<radialGradient id="coinG" cx=".35" cy=".3" r=".85">
<stop offset="0" stop-color="#ffe9a8"/><stop offset=".55" stop-color="#f5c542"/><stop offset="1" stop-color="#c98a1b"/></radialGradient>
""")

sprite("glow", 96, 96, '<circle cx="48" cy="48" r="46" fill="url(#glowG)"/>', """
<radialGradient id="glowG"><stop offset="0" stop-color="#fff" stop-opacity=".95"/>
<stop offset=".4" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
""")

sprite("plate", 260, 84, """
<rect x="2" y="2" width="256" height="80" rx="16" fill="#05070c" fill-opacity=".82"/>
<rect x="2" y="2" width="256" height="80" rx="16" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="2"/>
""")

sprite("gauge-frame", 180, 20, '<rect x="2" y="2" width="176" height="16" rx="8" fill="#fff" fill-opacity=".1"/>')
sprite("gauge-fill", 180, 20, """
<rect x="2" y="2" width="176" height="16" rx="8" fill="url(#gaugeG)"/>
""", """
<linearGradient id="gaugeG" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#d99a26"/><stop offset="1" stop-color="#f5c542"/></linearGradient>
""")

sprite("beacon", 48, 48, """
<circle cx="24" cy="24" r="22" fill="#e879f9" opacity=".25"/>
<circle cx="24" cy="24" r="9" fill="#e879f9"/>
<circle cx="24" cy="24" r="4" fill="#fff"/>
""")

# ---------------- write + rasterize ----------------
for name, (w, h, svg) in SPRITES.items():
    with open(os.path.join(SRC, name + ".svg"), "w") as f:
        f.write(svg)
print(f"{len(SPRITES)} sprite masters written")

from playwright.sync_api import sync_playwright

CHROME = "/home/hatch/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    page = browser.new_page(device_scale_factor=2)
    for name, (w, h, svg) in SPRITES.items():
        page.set_viewport_size({"width": w, "height": h})
        page.set_content(f'<body style="margin:0;background:transparent">{svg}</body>')
        page.wait_for_timeout(60)
        el = page.query_selector("svg")
        el.screenshot(path=os.path.join(OUT, name + ".png"), omit_background=True)
    browser.close()
print("rasterized to", OUT)
for name in sorted(SPRITES):
    p = os.path.join(OUT, name + ".png")
    print(name, os.path.getsize(p))
