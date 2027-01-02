#!/usr/bin/env python3
"""
PILLAR guide builder.

Pages share local, versioned CSS and JavaScript. Ship the complete docs directory
for offline use. Classic scripts keep search, translations and guides available
when readers open index.html from disk without a web server.

    python3 build.py

    src/_pillar.css       the stylesheet. Edit once, applies everywhere.
    src/content/*.html    one file per page. Body content ONLY, no <html>, no <style>.
    docs/                 output. This is the folder GitHub Pages serves.

ADDING A PAGE: drop a file in src/content/ and add a line to PAGES below. That is the whole process.
ADDING AN IMAGE: put it in src/img/ and reference it as img/thing.png. build.py copies
                 src/img into docs/img every build, so docs/ can always be deleted safely.
"""
import base64, hashlib, os, re, datetime, json, sys, shutil
from html import escape

sys.dont_write_bytecode = True   # keep src/ free of __pycache__
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "src"))
from glossary_terms import TERMS
from guide_facts import fact_list
from gear import equipment, inventory_actions
from body_map import body_marks
from field_guide import profile_options
from option_browser import option_records, render_options
from locale_build import write_languages
from procedures import format_procedures
from item_catalog import build_catalog
from infusion_guide import render_infusion_guide
from infusion_explorer import render_infusion_explorer
from mixture_guide import render_mixture_guide
from hardcore_medications import render_slow_push_guide, add_push_card_notes
from responsive_tables import responsive_tables
from route_lists import stack_route_lists
from print_reference import render_print_reference
from med_cards import compact_med_cards
from guide_outline import GuideOutline
from guide_answers import add_guide_answers
from catalog_answers import add_catalog_answers
from handbook import DIRECTORY, next_guide, MEDICATIONS, connect_lessons, contents, library, medication_index
from stats import render_stats
from game_controls import illustrate_controls
from source_embed import embed_code, write_bundle
from topic_sources import build_index
from reading_layout import reading_blocks, group_sections, fold_source_notes, heading_marks, plain

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
OUT = os.path.join(ROOT, "docs")

VERSION = "1.5.0.1 (B456)"
PUBLIC_URL = "https://hesherson.github.io/ACM-Extended-Wiki/"
REVIEWED = {"physics", "physics-flight", "breathing", "chest", "warming", "shock", "blood", "infusions", "drip", "cbrn", "troubleshooting", "clotting", "items", "iv-sets", "transport", "monitors", "injuries", "quick-reference", "airway", "ventilator", "accessibility", "zeus", "glossary", "ov_tbi", "ov_chest", "ov_oxygen", "ov_bleeding", "tbi", "obtunded", "blast", "index", "access", "medications", "descriptors", "fluids", "ov_access", "circulation", "settings", "menu", "ov_intro", "ov_circ", "oxygen", "flight", "bleeding", "debug"}

# slug, filename, nav title, nav group.
# The directory in handbook.py determines reading order.
PAGES = [
    ("index", "index.html", "Home", "Quick reference"),
    ("medications", "medications.html", "Medications", "Quick reference"),
    ("quick-reference", "quick-reference.html", "Charts", "Quick reference"),
    ("access", "access.html", "IV and IO access", "Quick reference"),
    ("iv-sets", "iv-sets.html", "IV sets", "Quick reference"),
    ("fluids", "fluids.html", "IV fluids", "Quick reference"),
    ("descriptors", "descriptors.html", "Exam findings", "Quick reference"),
    ("glossary", "glossary.html", "Glossary", "Quick reference"),
    ("items", "items.html", "Items", "Quick reference"),
    ("troubleshooting", "troubleshooting.html", "Troubleshooting", "Quick reference"),
    ("transport", "transport.html", "SKED & Talon II", "Systems"),
    ("monitors", "monitors.html", "Tempus & LifePak", "Systems"),
    ("injuries", "injuries.html", "Burns, infection & eye injuries", "Systems"),
    ("ventilator", "ventilator.html", "Ventway Sparrow", "Systems"),
    ("airway", "airway.html", "Airway management", "Systems"),
    ("breathing", "breathing.html", "Breathing assessment and support", "Systems"),
    ("chest", "chest.html", "Chest injuries", "Systems"),
    ("warming", "warming.html", "Warming and recovery", "Systems"),
    ("shock", "shock.html", "Blood loss and shock", "Systems"),
    ("blood", "blood.html", "Blood storage and transfusion", "Systems"),
    ("infusions", "infusions.html", "Syringes and infusions", "Systems"),
    ("drip", "drip.html", "Fluids and drip rates", "Systems"),
    ("cbrn", "cbrn.html", "CBRN", "Systems"),
    ("oxygen", "oxygen.html", "Oxygen delivery (DO₂)", "Systems"),
    ("bleeding", "bleeding.html", "Bleeding control", "Systems"),
    ("clotting", "clotting.html", "Clotting", "Systems"),
    ("circulation", "circulation.html", "Cardiac rhythms", "Systems"),
    ("tbi", "tbi.html", "Traumatic brain injury", "Systems"),
    ("obtunded", "obtunded.html", "Confusion and response", "Systems"),
    ("blast", "blast.html", "Blast overpressure", "Systems"),
    ("flight", "flight.html", "Care in flight", "Systems"),
    ("menu", "menu.html", "Medical menu", "Interface"),
    ("accessibility", "accessibility.html", "Accessibility", "Interface"),
    ("settings", "settings.html", "Addon options", "Reference"),
    ("zeus", "zeus.html", "Zeus and Eden modules", "Reference"),
    ("debug", "debug.html", "Debug menu", "Reference"),
    ("physics", "physics.html", "Core principles", "Physics in ACME"),
    ("physics-flight", "physics-flight.html", "Flight physiology", "Physics in ACME"),
    ("ov_intro", "ov_intro.html", "How systems connect", "Further reference"),
    ("ov_bleeding", "ov_bleeding.html", "CPR", "Further reference"),
    ("ov_oxygen", "ov_oxygen.html", "Check oxygen readings", "Further reference"),
    ("ov_circ", "ov_circ.html", "Rhythm treatment", "Further reference"),
    ("ov_chest", "ov_chest.html", "Choosing ventilation support", "Further reference"),
    ("ov_tbi", "ov_tbi.html", "Head injury assessment", "Further reference"),
    ("ov_access", "ov_access.html", "Calculate flow", "Further reference"),
]

PREVIOUS_LABELS = {
    "medications": "Medication cards Medication reference",
    "descriptors": "Clinical descriptors",
    "monitors": "Tempus Pro, Tempus LS & LifePak",
    "injuries": "Burns, infection & eyes",
    "airway": "Airway assessment adjuncts suction",
    "oxygen": "Oxygen Delivery (DO2)",
    "bleeding": "Hemorrhage bleeding control",
    "obtunded": "Obtunded states Confusion and obtundation",
    "menu": "Medical menu & controls",
    "settings": "Settings reference",
    "ov_bleeding": "Cardiopulmonary resuscitation",
    "ov_oxygen": "Oxygen readings",
    "ov_circ": "Rhythm treatment reference",
    "ov_access": "Flow calculation reference",
    "quick-reference": "Printable charts"
}

HEAD = """<!DOCTYPE html>
<html lang="en-US" data-palette="{default_palette}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<link rel="canonical" href="{canonical}">
<link rel="icon" type="image/png" href="img/acme-favicon.png">
<link rel="preload" as="font" type="font/ttf" href="Barlow-ExtraBold.ttf" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="RobotoCondensed.woff2" crossorigin>
<link rel="preload" href="{runtime}" as="script" fetchpriority="high">
<script>
{page_entry}
</script>
<link rel="stylesheet" href="{css}">
<script id="guide-data" async fetchpriority="low" src="{guides}" onerror="this.dataset.failed=1"></script>
</head>
<body>
<a class="skip-link" href="#mainContent">Skip to content</a>
<header class="mbar" id="mbar">
  <button type="button" class="mbar-burger" id="navBtn" aria-label="Open navigation" aria-expanded="false" aria-controls="sideNav">
    <span></span><span></span><span></span>
  </button>
  <a class="mbar-home" href="index.html">ACM Extended</a>
  <button type="button" class="mbar-search" id="mSearch" aria-label="Search">
    <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
      <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M12.8 12.8 L18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  </button>
</header>
<div class="nav-scrim" id="navScrim"></div>
<div class="tb-veil" id="veil"></div>
<div class="shell">
"""

FOOT = r"""
<footer>
  ACM Extended v{version} · {built}
</footer>
</main>
</div>
<div id="glpop" class="glpop" role="dialog" aria-modal="true" aria-labelledby="glpop-title" hidden>
  <div class="glpop-in">
    <div class="glpop-t" id="glpop-title" translate="no"></div>
    <div class="glpop-d" translate="no"></div>
    <button type="button" class="glpop-x">Close</button>
  </div>
</div>
<script src="{runtime}"></script>
</body>
</html>
"""

RUNTIME = r"""var TERMS={terms};
var IDX={index};
var QUESTIONS={questions};
var QUICK={quick};
(function(){{
  var pop=document.getElementById('glpop');
  var t=pop.querySelector('.glpop-t'), d=pop.querySelector('.glpop-d');
  var closeT=null, trigger=null;
  function open(button,focus){{
    var entry=window.WikiTerms?.definition(button.dataset.t);
    if(!entry) return;
    if(closeT){{ clearTimeout(closeT); closeT=null; }}
    trigger=button;
    t.textContent=entry.title;
    d.replaceChildren(...entry.body.childNodes);
    pop.hidden=false;
    pop.querySelector('.glpop-in').scrollTop=0;
    if(focus) pop.querySelector('.glpop-x').focus({{preventScroll:true}});
    requestAnimationFrame(function(){{if(trigger) pop.classList.add('on');}});
  }}
  function close(){{
    clearArm();
    if(!trigger) return;
    pop.classList.remove('on');
    if(pop.contains(document.activeElement) && trigger.isConnected) trigger.focus({{preventScroll:true}});
    trigger=null;
    closeT=setTimeout(function(){{pop.hidden=true;closeT=null;}},120);
  }}

  // Require actual mouse movement. Scrolling a term under a stationary
  // pointer must not open a dialog while someone reads a different section.
  var hoverT=null, armed=null;
  function clearArm(){{
    if(hoverT){{ clearTimeout(hoverT); hoverT=null; }}
    if(armed){{ armed.classList.remove('arming'); armed=null; }}
  }}
  document.addEventListener('pointermove',function(ev){{
    if(ev.pointerType!=='mouse'||ev.buttons) return;
    var b=ev.target.closest('.gl');
    if(!b || b===armed) return;
    clearArm();
    armed=b; b.classList.add('arming');
    hoverT=setTimeout(function(){{ if(b.isConnected) open(b,false); clearArm(); }},1000);
  }});
  document.addEventListener('mouseout',function(ev){{
    var b=ev.target.closest('.gl');
    if(b && b===armed) clearArm();
  }});
  document.addEventListener('visibilitychange',clearArm);

  document.addEventListener('click',function(ev){{
    var b=ev.target.closest('.gl');
    if(b){{ ev.preventDefault(); clearArm(); open(b,true); return; }}
    if(ev.target.closest('.glpop-x') || ev.target===pop) close();
  }});
  document.addEventListener('keydown',function(ev){{
    if(ev.key==='Escape') close();
    if(trigger && ev.key==='Tab'){{
      ev.preventDefault();
      pop.querySelector('.glpop-x').focus({{preventScroll:true}});
    }}
  }});
  window.addEventListener('wiki:leave-preview',close);
  window.addEventListener('hashchange',close);
  window.addEventListener('wiki-language-change',close);

  }})();

/* ---- MOBILE NAV DRAWER -------------------------------------------------------------------------
   Off canvas below the breakpoint. Everything that opens it also closes it, because a drawer you can
   only dismiss one way is a trap on a phone: the hamburger toggles, the scrim closes, Escape closes,
   and following any link closes so you never land on the new page with the nav still over it. */
(function(){{
  var btn=document.getElementById('navBtn'),
      scr=document.getElementById('navScrim'),
      side=document.getElementById('sideNav'),
      msearch=document.getElementById('mSearch');
  if(!btn||!side) return;
  var lastFocus=null, searchReturn=null;
  function setOpen(on,search){{
    var mobile=window.innerWidth<820;
    side.inert=mobile&&!on;
    var main=document.querySelector('main');
    if(main) main.inert=mobile&&on;
    var preview=document.getElementById('previewContent');
    if(preview) preview.inert=mobile&&on;
    var outline=document.getElementById('secbar');
    if(outline) outline.inert=mobile&&on;
    document.body.classList.toggle('nav-open',on);
    btn.setAttribute('aria-expanded',on?'true':'false');
    if(on){{
      lastFocus=document.activeElement;
      // A deep link can leave the search field above the visible rows.
      if(search && mobile && side.scrollTop>0){{
        searchReturn=side.scrollTop;
        side.scrollTop=0;
      }}
      var first=side.querySelector('a,button,input');
      if(first) first.focus({{preventScroll:true}});
    }} else {{
      if(mobile && searchReturn!==null && !side.scrollTop) side.scrollTop=searchReturn;
      searchReturn=null;
      if(lastFocus&&lastFocus.focus) lastFocus.focus({{preventScroll:true}});
    }}
  }}
  btn.addEventListener('click',function(){{ setOpen(!document.body.classList.contains('nav-open')); }});
  if(scr) scr.addEventListener('click',function(){{ setOpen(false); }});
  document.addEventListener('keydown',function(ev){{ if(ev.key==='Escape' && !ev.target.closest('dialog')) setOpen(false); }});
  /* Any nav link closes it. Same page anchors would otherwise leave the drawer covering the section
     it just scrolled to. */
  side.addEventListener('click',function(ev){{
    if(ev.target.closest&&ev.target.closest('a')) setOpen(false);
  }});
  /* The search button opens the drawer and puts the cursor in the field, so search is one tap from
     the top bar rather than hidden behind the menu. */
  if(msearch) msearch.addEventListener('click',function(){{
    var q=document.getElementById('q');
    if(q && q.closest('.start-page')){{
      setOpen(false);
      q.focus();
      q.scrollIntoView({{ block: 'center' }});
      return;
    }}
    setOpen(true,true);
    if(q) q.focus({{preventScroll:true}});
  }});
  /* Rotating to a wide screen must not leave the body locked from a drawer that no longer exists. */
  var mq=window.matchMedia('(min-width:820px)');
  function sync(){{
    if(mq.matches) setOpen(false);
    else side.inert=!document.body.classList.contains('nav-open');
  }}
  document.addEventListener('keydown',function(ev){{
    if(ev.key!=='Tab'||ev.target.closest('dialog')||mq.matches||!document.body.classList.contains('nav-open')) return;
    var items=[btn].concat([].slice.call(side.querySelectorAll('a,button,input,select,summary,[tabindex="0"]')));
    items=items.filter(function(el){{return !el.disabled&&el.getClientRects().length;}});
    var index=items.indexOf(document.activeElement), next=index+(ev.shiftKey?-1:1);
    if(index<0||next<0||next>=items.length){{
      ev.preventDefault();
      (ev.shiftKey?items[items.length-1]:items[0]).focus();
    }}
  }});
  sync();
  if(mq.addEventListener) mq.addEventListener('change',sync); else if(mq.addListener) mq.addListener(sync);
}})();

{reference_js}
"""




def apply_terms(body):
    """{{slug}} or {{slug|shown text}} becomes a clickable term. Unknown slugs are reported rather than
    silently rendered as literal braces, because a typo would otherwise ship as visible junk."""
    missing = []

    def sub(m):
        raw = m.group(1)
        slug, _, shown = raw.partition("|")
        slug = slug.strip()
        if slug not in TERMS:
            missing.append(slug)
            return shown or slug
        label = shown.strip() if shown else TERMS[slug][0]
        return f'<button type="button" class="gl" data-t="{slug}">{label}</button>'

    return re.sub(r"\{\{([^}]+)\}\}", sub, body), missing


def format_actions(body):
    """Normalize older bracketed labels and grouped controls to plain action names."""
    def group(m):
        controls = re.sub(r'<b>\[?(.*?)\]?</b>', r'<span class="game-action" data-no-glossary>\1</span>', m[2])
        label = 'Actions:' if controls.count('class="game-action"') > 1 else 'Action:'
        return m[1] + f'<span class="action-label">{label}</span>' + controls + '</div>'
    body = re.sub(r'(<div class="item-actions"[^>]*>)(.*?)</div>', group, body, flags=re.S)
    return re.sub(r'(<span class="game-action"[^>]*>)\[([^<]+)\]</span>', r'\1\2</span>', body)


def add_anchors(body):
    """Give every h2 an id so search results and the sidebar can deep link to a section."""
    def sub(m):
        text = re.sub(r"<[^>]+>", "", m.group(1))
        slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
        return f'<h2 id="{slug}">{m.group(1)}</h2>'
    return re.sub(r"<h2>(.*?)</h2>", sub, body)


def group_field_labels(body):
    """Keep a caption in one layout row even when glossary terms are inserted."""
    def group(m):
        caption = m.group(2)
        if not caption.strip() or 'ref-label-text' in caption:
            return m.group(0)
        return m.group(1) + '<span class="ref-label-text">' + caption + '</span>'
    return re.sub(r'(<label\b[^>]*>)((?:(?!</label>).)*?)(?=<(?:input|select|textarea)\b)', group, body, flags=re.S)


def add_card_anchors(body):
    """Give drug cards and injury cards ids too. On a page like medications the h2 sections are only
    scaffolding and the real navigation targets are the 19 cards, so the rail needs to reach them."""
    def drug(m):
        slug = re.sub(r"[^a-z0-9]+", "-", m.group(1).lower()).strip("-")
        return f'<div class="drug" id="d-{slug}"><header><span class="dn">{m.group(1)}</span>'
    body = re.sub(r'<div class="drug">\s*<header><span class="dn">([^<]+)</span>', drug, body)

    def inj(m):
        slug = re.sub(r"[^a-z0-9]+", "-", m.group(1).lower()).strip("-")
        return f'<article class="icard" id="c-{slug}"><header><span class="iname">{m.group(1)}</span>'
    body = re.sub(r'<article class="icard">\s*<header><span class="iname">([^<]+)</span>', inj, body)
    return body


def index_page(slug, fname, title, body):
    """One search record per section: page, heading, anchor, and the visible text under it."""
    recs = []
    # Technical panels are searchable without putting SQF in the guide snippets.
    panels = r'<details class="nerd-stats" id="([^"]+)" data-stats-title="([^"]+)">.*?<!-- end stats -->'
    for panel in re.finditer(panels, body, re.S):
        recs.append({"p": title, "f": fname, "a": panel[1], "h": "Stats for Nerds > " + panel[2],
                     "t": panel[2] + " charts, calculations and game code", "aliases": "stats for nerds SQF"})
    body = re.sub(panels, " ", body, flags=re.S)
    # Skip hidden citations and chart geometry when building search excerpts.
    body = re.sub(r'<(?:svg|script|style)\b[^>]*>.*?</(?:svg|script|style)>|<details class="source-details"[^>]*>.*?</details>', ' ', body, flags=re.S)
    # A printed sheet's abbreviation key is not a guide to each listed term.
    body = re.sub(r'<span class="print-terms"[^>]*>.*?</span>', ' ', body, flags=re.S)
    marks = heading_marks(body)
    lead = plain(body[:marks[0][0]] if marks else body)
    recs.append({"p": title, "f": fname, "a": "", "h": title,
                 "t": re.sub(r"\s+", " ", lead).strip()[:900]})
    for i, (_, _, anchor, head, end) in enumerate(marks):
        next_start = marks[i + 1][0] if i + 1 < len(marks) else len(body)
        txt = plain(body[end:next_start])
        recs.append({"p": title, "f": fname, "a": anchor, "h": head,
                     "t": re.sub(r"\s+", " ", txt).strip()[:2400]})
    # Named procedure steps can occur deep in a long guide without crowding the sidebar.
    for step in re.finditer(r'<h[345] id="([^"]+)"[^>]*>(.*?)</h[345]>', body, re.S):
        if step[1].startswith('iv-step-') or step[1] in {r['a'] for r in recs}:
            continue
        section = re.split(r'<h[2345]\b|</article>|</section>', body[step.end():], maxsplit=1)[0]
        recs.append({"p": title, "f": fname, "a": step[1], "h": plain(step[2]), "t": plain(section)[:680]})
    # Index each medication card separately, including cards deep inside one h2 section.
    cards = list(re.finditer(r'<div class="drug" id="([^"]+)"><header><span class="dn">([^<]+)</span>', body))
    for i, match in enumerate(cards):
        end = cards[i + 1].start() if i + 1 < len(cards) else len(body)
        next_section = re.search(r'<h2 id="', body[match.end():end])
        if next_section:
            end = match.end() + next_section.start()
        chunk = re.sub(r"<svg\b[^>]*>.*?</svg>", " ", body[match.start():end], flags=re.S)
        # Index the worked example, not every value in the clamp control.
        chunk = re.sub(r'<select[^>]*>.*?</select>', ' ', chunk, flags=re.S)
        text = plain(chunk)
        info = MEDICATIONS[match.group(1)]
        recs.append({"p": title, "f": fname, "a": match.group(1), "h": match.group(2),
                     "aliases": info["aliases"] + " " + info["class"],
                     "t": re.sub(r"\s+", " ", text).strip()[:4000]})
        # Only index infusion tabs that are present on the finished card.
        panel_id = "infusion-" + match.group(1).removeprefix("d-")
        panel = re.search(r'<div\b[^>]* id="' + re.escape(panel_id) + r'"[^>]*>', chunk)
        if panel:
            recs.append({"p": title, "f": fname, "a": panel_id, "h": match.group(2) + " > Infusion",
                         "t": plain(chunk[panel.end():])[:680]})
    # Infusion rows remain individually searchable beyond the section excerpt.
    for match in re.finditer(r'<tr\b(?=[^>]* id="([^"]+)")(?=[^>]* data-infusion="([^"]+)")[^>]*>(.*?)</tr>', body, re.S):
        text = plain(match.group(3))
        # Unsupported products have a row explaining the restriction, not a bag.
        suffix = " infusion" if " data-art=" in match.group(0) else " > Missing bag options"
        recs.append({"p": title, "f": fname, "a": match.group(1), "h": match.group(2) + suffix,
                     "t": re.sub(r"\s+", " ", text).strip()[:1500]})
    # Keep individual settings and push times discoverable beyond the section excerpt.
    if slug == "settings":
        recs.extend(option_records(title, fname))
    for match in re.finditer(r'<details\b(?=[^>]* id="([^"]+)")(?=[^>]* data-hardcore-setting=)[^>]*>(.*?)</details>', body, re.S):
        heading = re.search(r'<span class="dd-name">(.*?)</span>', match.group(2), re.S)
        if not heading:
            continue
        text = plain(match.group(2))
        recs.append({"p": title, "f": fname, "a": match.group(1),
                     "h": re.sub(r"<[^>]+>", "", heading.group(1)),
                     "t": re.sub(r"\s+", " ", text).strip()[:1800]})
    for match in re.finditer(r'<tr\b(?=[^>]* id="(slow-push-[^"]+)")(?=[^>]* data-push-default=)[^>]*>(.*?)</tr>', body, re.S):
        heading = re.search(r'<th\b[^>]*>.*?<a\b[^>]*>(.*?)</a>', match.group(2), re.S)
        if not heading:
            continue
        text = plain(match.group(2))
        recs.append({"p": title, "f": fname, "a": match.group(1),
                     "h": re.sub(r"<[^>]+>", "", heading.group(1)) + " push time",
                     "t": re.sub(r"\s+", " ", text).strip()[:1500]})
    return recs


def glossary_page():
    """Generated from TERMS so the glossary and the popups can never disagree."""
    out = ['<div class="eyebrow">PILLAR <span class="tag">//</span> REFERENCE</div>',
           "<h1>Glossary</h1>",
           '<p class="lede">Select a term with a dotted underline in any guide to open its definition.</p>',
           '<div class="rule"></div>',
           '<section class="sec"><div class="sec-head"><span class="sec-num">01</span><span class="legacy-anchor" id="term-dimercaprol" aria-hidden="true"></span><h2>All terms</h2></div>',
           '<div class="glist">']
    for slug in sorted(TERMS, key=lambda k: TERMS[k][0].lower()):
        name, desc = TERMS[slug]
        if "\n" in desc:
            desc = fact_list(desc.splitlines())
        out.append(f'  <div class="gitem" id="term-{slug}"><div class="gt">{name}</div><div class="gd">{desc}</div></div>')
    out += ["</div>", "</section>"]
    return "\n".join(out)


# The column order is shared by the local navigation and control dictionaries.
LANGUAGES = [
    ("de", "Deutsch", "German"), ("es", "Español", "Spanish"),
    ("fr", "Français", "French"), ("it", "Italiano", "Italian"),
    ("nl", "Nederlands", "Dutch"), ("pl", "Polski", "Polish"),
    ("pt", "Português", "Portuguese"), ("tr", "Türkçe", "Turkish"),
    ("ru", "Русский", "Russian"), ("uk", "Українська", "Ukrainian"),
    ("ar", "العربية", "Arabic"), ("zh-CN", "简体中文", "Chinese"),
    ("ja", "日本語", "Japanese"), ("ko", "한국어", "Korean"),
]


def offline_button():
    url = "https://github.com/hesherson/ACM-Extended-Wiki/releases/download/offline/ACM-Extended-Wiki.zip"
    label = '<span>Download wiki</span><small translate="no">ZIP</small>'
    return (f'<a class="offline-download" href="{url}" download="ACM-Extended-Wiki.zip" '
            'aria-label="Download wiki" title="Download wiki">'
            '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" '
            'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'
            f'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>{label}</a>')


# The first choice is the default, including the static offline pages.
PALETTES = {
    "colorblind": "ACME Theme",
    "solarized": "Solarized",
    "monokai": "Monokai",
    "gruvbox": "Gruvbox 8",
    "monochrome": "Monochrome"
}


def palette_button():
    choices = []
    for key, label in PALETTES.items():
        name = f'<span translate="no">{label}</span>' if key != 'monochrome' else f'<span>{label}</span>'
        if key == 'colorblind':
            name = f'<span>{name} <small>(colorblind friendly)</small></span>'
        choices.append(
            f'<button type="button" data-theme-choice="{key}" role="menuitemradio" aria-checked="false" tabindex="-1">'
            f'<span class="palette-swatch" aria-hidden="true" data-sample="{key}"></span>{name}</button>')
    return (
        '<button type="button" id="paletteBtn" title="Color theme" aria-label="Color theme" '
        'aria-expanded="false" aria-haspopup="menu" aria-controls="paletteMenu" hidden>'
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">'
        '<path d="M12 2.25a9.75 9.75 0 1 0 0 19.5c1.9 0 2.82-1.66 1.94-3.12l-.73-1.2c-.73-1.26.08-2.72 1.63-2.72h2.22c3 0 4.69-1.9 4.69-4.64C21.75 5.81 17.04 2.25 12 2.25Z" '
        'stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'
        '<g fill="currentColor"><circle cx="6.45" cy="12.4" r="1.34"/><circle cx="8.5" cy="8.03" r="1.34"/>'
        '<circle cx="12.98" cy="6.75" r="1.34"/><circle cx="17.13" cy="9.1" r="1.34"/></g></svg></button>'
        '<div id="paletteMenu" role="menu" aria-labelledby="paletteTitle" hidden>'
        '<strong id="paletteTitle">Color theme</strong>' + ''.join(choices) + '</div>')


def masthead(current, outlines):
    """The same directory, settings and search feed the phone drawer."""
    out = ['<aside class="side" id="sideNav">',
           '  <div class="side-head">',
           '    <a class="brand-text" href="index.html" aria-label="ACM Extended"><img class="brand-logo" src="img/acme-logo.png" width="112" height="112" alt="">'
           f'<span class="brand-name">ACM Extended</span><span class="ver">v{VERSION}</span></a>',
           '    <button type="button" id="guidePreferences" title="Reader settings" aria-label="Reader settings" aria-haspopup="dialog">'
           '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'
           '<path d="M2 6h4m5 0h11M2 18h11m5 0h4"/><circle cx="8.5" cy="6" r="2.5"/><circle cx="15.5" cy="18" r="2.5"/></svg></button>',
           '  </div>',
           '  <div class="tb-wrap">',
           '    <input id="q" class="tb-q" type="search" placeholder="Search the wiki" aria-label="Search the wiki" autocomplete="off" spellcheck="false">',
           '    <div id="qr" class="tb-res" hidden></div>',
           '  </div>',
           library(current, PAGES, outlines),
           '  <button type="button" id="statsToggle" aria-pressed="false"><img src="img/stats-nerd.png" title="St. Miner" aria-hidden="true" width="36" height="36" alt=""><span>Stats for Nerds</span>'
           '<span class="nerd-speech" aria-hidden="true">well ackchyually...</span></button>',
           '  <div class="sidebar-tools">',
           '    <details class="preferences notranslate" data-language-picker translate="no">',
           '      <summary id="wiki-language" title="Choose language">',
           '        <span class="language-flag" aria-hidden="true"></span>',
           '        <span class="wiki-visually-hidden">Language</span><span data-language-current lang="en-US">English (US)</span><span data-language-short aria-hidden="true">EN</span>',
           '      </summary>',
           '      <div class="language-options" role="group" aria-label="Choose language">',
           '        <button type="button" data-language="en-US" lang="en-US" disabled><span class="language-flag" aria-hidden="true"></span><bdi>English (US)</bdi></button>',
           '        <button type="button" data-language="en-GB" lang="en-GB" disabled><span class="language-flag" aria-hidden="true"></span><bdi>English (UK)</bdi></button>',
           '        <div class="language-list">',
           *(f'          <button type="button" data-language="{code}" lang="{code}" aria-describedby="language-note" '
             f'title="{name}" disabled><span class="language-flag" aria-hidden="true"></span><bdi>{native}</bdi></button>' for code, native, name in LANGUAGES),
           '        </div>',
           '        <p id="language-note" data-language-note role="status">Enable JavaScript to change language.</p>',
           '      </div>',
           '    </details>',
           palette_button(),
           '    <button type="button" class="nightbtn" id="nightBtn" aria-label="Finder Mode" title="Finder Mode" aria-pressed="false">',
           '      <svg class="finder-eye" width="27" height="27" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">',
           '        <path class="finder-focus" d="M2 10V4h6m16 0h6v6M2 22v6h6m16 0h6v-6"/>',
           '        <path d="M2 16Q8 7.5 16 7.5T30 16Q24 24.5 16 24.5T2 16Z"/>',
           '        <g class="finder-gaze">',
           '          <circle class="finder-lens" cx="16" cy="16" r="5" stroke-width="1.8" pathLength="36" stroke-dasharray="9 3"/>',
           '          <circle class="finder-core" cx="16" cy="16" r="2.5" fill="currentColor" stroke="none"/>',
           '        </g>',
           '      </svg>',
           '    </button>',
           '  </div></aside>']
    return "\n".join(out)


def procedure_video(match):
    """Embed captions so the player works on disk without a local web server."""
    name, duration, caption = match.groups()
    with open(os.path.join(SRC, "video", name + ".vtt"), encoding="utf8") as stream:
        cues = base64.b64encode(stream.read().encode("utf8")).decode("ascii")
    return (f'<figure class="procedure-video" data-no-glossary>'
            f'<div class="clip-frame"><video width="1920" height="1080" controls playsinline preload="none" '
            f'aria-labelledby="clip-{name}" poster="video/{name}.webp" src="video/{name}.mp4">'
            f'<track kind="captions" label="English" srclang="en" src="data:text/vtt;base64,{cues}">'
            f'</video><button class="clip-play" type="button" aria-describedby="clip-{name}" hidden>'
            f'<span><span>Play</span><bdi translate="no">{duration}</bdi></span></button>'
            f'</div><figcaption id="clip-{name}">{escape(caption)}</figcaption></figure>')


def build():
    retired = os.path.join(OUT, "ov_traps.html")
    if os.path.isfile(retired):
        os.remove(retired)
    css = "\n".join(open(os.path.join(SRC, name), encoding="utf-8").read()
                    for name in ("_pillar.css", "visual-reference.css", "slideshow.css", "capnography.css", "rhythm-waveforms.css", "chest-seal.css", "chest-walk.css", "languages.css", "infusion-guide.css", "infusion-explorer.css", "mixture-guide.css", "hardcore-reference.css", "route-lists.css", "mobile-layout.css", "reading-layout.css", "print-reference.css", "wiki.css", "palette.css", "handbook.css", "search.css", "neck-joke.css", "magic-carpet.css", "directory.css", "information.css", "medications.css", "med-picker.css", "language-control.css", "trees.css", "stats.css", "theme-motion.css", "stats-toggle.css", "code-view.css", "game-controls.css", "function-lists.css", "experimental.css", "photo-zoom.css", "lesson-flow.css", "lesson-pull.css", "swipe.css", "snippets.css", "reader-tools.css", "quick-tour.css", "procedures.css", "troubleshooting.css", "physics.css", "practice.css", "field-tools.css", "map-reference.css", "experimental/torso/guide.css", "experimental/efast/guide.css")
                    if os.path.isfile(os.path.join(SRC, name)))
    # All features can appear during a session without replacing the document.
    def source(name):
        with open(os.path.join(SRC, name), encoding="utf-8") as file:
            return file.read()

    for name in ("home", "items", "blood-match", "options", "tempus/tour",
                 "ventway/guide", "ventway/live", "device-player"):
        style = source(name + ".css")
        if name.startswith("ventway/"):
            style = style.replace('url("art/', 'url("ventway/art/')
        css += "\n" + style
    # Keep local and published titles identical, including offline file:// previews.
    with open(os.path.join(SRC, "fonts", "roboto.woff2"), "rb") as font:
        encoded = base64.b64encode(font.read()).decode("ascii")
    css = ('@font-face{font-family:Roboto;src:url(data:font/woff2;base64,' + encoded
           + ') format("woff2");font-weight:100 900;font-style:normal;font-display:swap}\n' + css)
    with open(os.path.join(SRC, "page-entry.js"), encoding="utf-8") as script:
        page_entry = script.read().replace("/*PALETTES*/[]", json.dumps(list(PALETTES)))
    versions = write_languages(OUT, LANGUAGES)
    with open(os.path.join(SRC, "language-loader.js"), encoding="utf-8") as script:
        page_entry = script.read().replace("/*LANGUAGES*/{}", versions) + "\n" + page_entry
    def scripts(*names):
        return "\n".join(source(name + ".js") for name in names)

    # A single reader owns global controls. The lifetime of listeners, timers
    # and device audio inside mountGuide ends when its article is replaced.
    permanent = scripts("abbreviations", "languages", "palette", "term-search", "language-search", "matching", "answer-search", "search-focus", "search-compare", "neck-joke", "code-syntax", "code-explorer", "code-view", "reading-place", "swipe", "lesson-pull", "snippets", "bookmark-sync", "reader-tools", "field-tools", "tree-path", "reader")
    permanent = permanent.replace("/*ABBREVIATIONS*/{}", source("abbreviations.json"))
    names = json.loads(source("locales/medication-names.json"))
    permanent = permanent.replace("/*MEDICATION_NAMES*/{}", json.dumps(names, ensure_ascii=False))
    permanent = permanent.replace("/*MEDICATION_KEYS*/[]", json.dumps(list(names)))
    permanent = permanent.replace("/*SERVER_RULES*/{}", profile_options(source("content/settings.html")))
    article = scripts("reference", "placement", "slideshow", "procedure-video", "chart-readouts", "suction-guide", "capnography",
                      "rhythm-waveforms", "chest-seal", "chest-walk", "infusion-guide", "infusion-clamp", "infusion-explorer",
                      "mixture-guide", "print-reference", "screens", "menu-photos", "topic-peek", "medication-ripple", "handbook",
                      "magic-carpet", "search", "search-history", "stats", "stats-toggle")
    features = {
        "menu": ("map-reference",),
        "physics-flight": ("climb-study",),
        "index": ("home", "quick-tour"), "items": ("items",), "blood": ("blood-match",), "settings": ("options",),
        "monitors": ("tempus/hover", "tempus/tour"),
        "ventilator": ("ventway/fields", "ventway/live", "ventway/graph", "ventway/guide"),
    }
    article += "\nif (view.slug === 'monitors' || view.slug === 'ventilator') {\n" + scripts(
        "device-player", "tempus/callout") + "\n}\n"
    for slug, names in features.items():
        article += f"if (view.slug === '{slug}') {{\n" + scripts(*names) + "\n}\n"
    article = article.replace("/*MAP_FOCUS*/{}", json.dumps({key: mark['focus'] for key, mark in json.loads(source("body-map.json")).items()}))
    article += "\n" + scripts("practice", "related-preview")
    reference_js = (permanent + "\nwindow.WikiReaderReady = startReader(function mountGuide(view) {\n"
                    "const {listen, cleanup:viewCleanup, requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout, "
                    "setInterval, clearInterval, MutationObserver, ResizeObserver, IntersectionObserver} = view;\n"
                    + article + "\n}, function startShell() {\n" + scripts("experimental", "experimental/efast/guide", "navigation") + "\n});\n")
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(OUT, "img"), exist_ok=True)

    shutil.copytree(os.path.join(SRC, "flags"), os.path.join(OUT, "flags"), dirs_exist_ok=True)
    shutil.copy2(os.path.join(SRC, "fonts", "OFL.txt"), os.path.join(OUT, "Roboto-LICENSE.txt"))

    for asset in ("RobotoCondensed.woff2", "Barlow-ExtraBold.ttf", "Barlow-LICENSE.txt"):
        shutil.copy2(os.path.join(SRC, "fonts", asset), os.path.join(OUT, asset))

    # The instrument screens run in sandboxed frames and use local sample data.
    # Opaque local frames cannot fetch sibling scripts in Chrome. Inline them here.
    instrument_src, instrument_out = os.path.join(SRC, "tempus"), os.path.join(OUT, "tempus")
    os.makedirs(instrument_out, exist_ok=True)
    for name in ("device-player.js", "device-player.css"):
        shutil.copyfile(os.path.join(SRC, name), os.path.join(OUT, name))
    for folder in ("audio", "art"):
        assets = os.path.join(instrument_src, folder)
        if os.path.isdir(assets):
            shutil.copytree(assets, os.path.join(instrument_out, folder), dirs_exist_ok=True)
    for name in ("tour.css", "callout.js", "hover.js", "tour.js"):
        shutil.copyfile(os.path.join(instrument_src, name), os.path.join(instrument_out, name))
    for name in ("pro.html", "ls.html"):
        screen = open(os.path.join(instrument_src, name), encoding="utf-8-sig").read()
        for js in ("pro-demo.js", "hover.js", "bridge.js"):
            code = open(os.path.join(instrument_src, js), encoding="utf-8-sig").read()
            screen = screen.replace(f'<script src="{js}"></script>', f'<script>{code}</script>')
        open(os.path.join(instrument_out, name), "w", encoding="utf-8").write(screen)


    shutil.copytree(os.path.join(SRC, "experimental"), os.path.join(OUT, "experimental"),
                    dirs_exist_ok=True, ignore=shutil.ignore_patterns("panel.html", "labels.json", "*.md"))
    # Standalone SVG images cannot fetch linked bitmaps. Embed the same
    # menu artwork for the labelled figure and the fullscreen photo viewer.
    torso = os.path.join(SRC, "experimental", "torso")
    def region_image(match):
        with open(os.path.join(torso, match[1]), "rb") as bitmap:
            return 'href="data:image/png;base64,' + base64.b64encode(bitmap.read()).decode("ascii") + '"'
    with open(os.path.join(torso, "regions.svg"), encoding="utf-8") as artwork:
        regions = re.sub(r'href="([a-z_]+\.png)"', region_image, artwork.read())
    with open(os.path.join(OUT, "experimental", "torso", "regions.svg"), "w", encoding="utf-8", newline="\n") as image:
        image.write(regions)
    shutil.copytree(os.path.join(SRC, "ventway"), os.path.join(OUT, "ventway"), dirs_exist_ok=True, ignore=shutil.ignore_patterns("panel.html"))

    # IMAGES. src/img is the source of truth and docs/img is a copy, rebuilt from it every time.
    # These used to live only in docs/img, which is build output: the documented fix for stale
    # inlined CSS is to delete docs/ wholesale, and that silently took every image with it.
    # Source and output must not share a directory.
    src_img = os.path.join(SRC, "img")
    copied = 0
    if os.path.isdir(src_img):
        for directory, _, filenames in os.walk(src_img):
            for fn in sorted(filenames):
                s = os.path.join(directory, fn)
                relative = os.path.relpath(s, src_img)
                target = os.path.join(OUT, "img", relative)
                os.makedirs(os.path.dirname(target), exist_ok=True)
                shutil.copy2(s, target)
                copied += 1
    audio_src = os.path.join(SRC, "audio")
    if os.path.isdir(audio_src):
        shutil.copytree(audio_src, os.path.join(OUT, "audio"), dirs_exist_ok=True)
    video_src = os.path.join(SRC, "video")
    if os.path.isdir(video_src):
        video_out = os.path.join(OUT, "video")
        os.makedirs(video_out, exist_ok=True)
        for clip in os.scandir(video_src):
            if clip.is_file() and clip.name.endswith((".mp4", ".webp")):
                shutil.copy2(clip.path, video_out)
    built = datetime.date.today().strftime("%d %b %Y")

    # PASS 1: read and transform every body, and build the search index from the result.
    bodies, index, missing, badterms = {}, [], [], []
    for slug, fname, title, group in PAGES:
        if slug == "items":
            bodies[slug], records = build_catalog()
            index.extend(records)
            continue
        if slug == "glossary":
            body = glossary_page()
        elif slug == "quick-reference":
            body = render_print_reference()
        else:
            cpath = os.path.join(SRC, "content", slug + ".html")
            if not os.path.exists(cpath):
                missing.append(slug)
                continue
            body = open(cpath, encoding="utf-8").read()
            if "<!-- INFUSION_RANGES -->" in body:
                body = body.replace("<!-- INFUSION_RANGES -->", render_infusion_guide())
                body = body.replace("<!-- INFUSION_EXPLORER -->", render_infusion_explorer())
                body = body.replace("<!-- MEDICATION_MIXTURES -->", render_mixture_guide())
                body = body.replace("<!-- SLOW_PUSH_GUIDE -->", render_slow_push_guide())
        if slug not in REVIEWED:
            body = ('<div class="article-status">This article is retained from the previous guide '
                    'and awaits review against the current fork. See the '
                    '<a href="index.html#article-revision">article revision notes</a>.</div>') + body
        body = body.replace("PILLAR", "ACM EXTENDED")
        if slug == "medications":
            body = compact_med_cards(add_push_card_notes(body))
        body = re.sub(r'<div class="eyebrow">.*?</div>', '', body, flags=re.S)
        # Shared IV and IO effects occupy a single row in the pocket cards.
        if slug != "medications":
            body = stack_route_lists(body)
        body, miss = apply_terms(body)
        badterms += [(slug, m) for m in miss]
        body = group_field_labels(body)
        body = add_anchors(body)
        body = add_card_anchors(body)
        if slug == "medications":
            body = body.replace("<!-- MEDICATION_INDEX -->", medication_index(body))
        body = group_sections(slug, equipment(body))
        # The tour is a standalone opening section, outside the setup chapters.
        if slug == "ventilator":
            with open(os.path.join(SRC, "ventway", "panel.html"), encoding="utf-8-sig") as panel:
                body = body.replace("<!-- VENTWAY_TOUR -->", panel.read())
        if slug not in {"quick-reference", "glossary"}:
            body = fold_source_notes(body)
        body = render_stats(body)
        body = responsive_tables(body)
        body = reading_blocks(slug, illustrate_controls(format_actions(body), slug))
        body = format_procedures(slug, body)
        body = body_marks(embed_code(body))
        body = re.sub(r'<!-- video: ([a-z-]+) (\d+:\d{2}) (.+?) -->', procedure_video, body)
        bodies[slug] = body
        records = index_page(slug, fname, title, body)
        if slug in PREVIOUS_LABELS:
            next(r for r in records if not r["a"])["aliases"] = PREVIOUS_LABELS[slug]
        index += records

    # Store lookup phrases on their destination so translated results use the
    # same headings as the page and its outline. Broken targets fail the build.
    records = {r["f"] + "#" + r["a"]: r for r in index}
    with open(os.path.join(SRC, "search_routes.json"), encoding="utf-8") as routes:
        for href, phrases in json.load(routes).items():
            if href not in records:
                raise ValueError(f"Missing search destination: {href}")
            records[href]["phrases"] = phrases

    connect_lessons(bodies)

    # PASS 2: ship one local script with the full search index. All pages
    # reference the same URL until the content of the bundle changes.
    with open(os.path.join(SRC, "search_questions.json"), encoding="utf-8-sig") as src:
        questions = json.load(src)
    for question in questions:
        file, _, anchor = question["href"].partition("#")
        dest = bodies.get(file.removesuffix(".html"), "")
        if not dest or (anchor and f'id="{anchor}"' not in dest):
            raise ValueError(f"Missing answer for {question['ask']}: {question['href']}")
    questions_json = json.dumps(questions, separators=(",", ":")).replace("<", r"\u003c")
    quick = json.loads(source('quick-answers.json'))
    for entry in quick:
        file, _, anchor = entry['href'].partition('#')
        slug = file.split('?')[0].removesuffix('.html')
        if f'id="{anchor}"' not in bodies[slug]:
            raise ValueError(f"Missing quick answer destination: {entry['href']}")
    quick_json = json.dumps(quick, separators=(",", ":")).replace("<", r"\u003c")
    option_images = set()
    for anchor, heading, phrases in [
        ("torso-zones", "Torso zones", ["torso zones", "torso zone", "chest and abdomen", "experimental zone"]),
        ("efast", "eFAST", ["efast", "e fast", "ultrasound", "efast scan", "experimental ultrasound"]),
    ]:
        index.append({"p": "Experimental Zone", "f": "index.html", "a": anchor, "h": heading,
                      "phrases": phrases, "aliases": " ".join(phrases), "t": "Development preview"})
    bodies["index"] = bodies["index"].replace("<!-- offline-download -->", offline_button())
    bodies["items"] = inventory_actions(bodies)
    # Generate both menus from the final article so images, items and
    # disclosure titles keep their real order and the same link targets.
    outlines = {}
    guides_with_parts = {s for group in DIRECTORY.values() for s in group} | {'troubleshooting'}
    for slug, body in bodies.items():
        parts = {}
        if slug in guides_with_parts:
            body, parts = GuideOutline(body).result()
            bodies[slug] = body
        outlines[slug] = (heading_marks(body), parts)
    add_guide_answers(index, bodies, outlines)
    add_catalog_answers(index, bodies)
    for record in index:
        if not record.get('facts') and not record.get('answers'):
            raise ValueError(f"Missing search answer for {record['f']}#{record['a']}")
    idx_json = json.dumps(index, sort_keys=True, separators=(",", ":"))
    terms_json = json.dumps(TERMS, sort_keys=True, separators=(",", ":"))

    def shared(filename, content):
        data = (content.rstrip() + "\n").encode("utf-8")
        with open(os.path.join(OUT, filename), "wb") as target:
            target.write(data)
        return filename + "?v=" + hashlib.sha256(data).hexdigest()[:12]

    # Keep the small topic map available without loading a single source file.
    topics = json.dumps(build_index(bodies), separators=(",", ":"))
    reference_js = reference_js.replace("/*CODE_TOPICS*/{}", topics)
    reference_js = reference_js.replace("/*CODE_REVISION*/''", repr(write_bundle(OUT)))
    style_url = shared("wiki.css", css)
    runtime_url = shared("wiki.js", RUNTIME.format(terms=terms_json, index=idx_json,
                                                   questions=questions_json, quick=quick_json, reference_js=reference_js))
    with open(os.path.join(SRC, "home-questions.json"), encoding="utf-8") as prompts:
        localized = json.load(prompts)
    if set(localized) != {code for code, _, _ in LANGUAGES} or any(len(phrases) != 6 for phrases in localized.values()):
        raise ValueError("Provide a search prompt and five linked examples for every translation")
    examples = json.dumps(localized, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    home_prompts = f'<script id="localized-prompts" type="application/json">{examples}</script>'
    # Resolve old guide bookmarks before paint, including offline and translated URLs.
    with open(os.path.join(SRC, "guide-redirects.json"), encoding="utf-8") as src:
        redirects = json.load(src)
    # The preview is a sibling of the reader, independent of the active guide.
    # No navigation or new document is needed to switch between them offline.
    with open(os.path.join(SRC, "zone.html"), encoding="utf-8") as fragment:
        zone = fragment.read()
    for demo in ("torso", "efast"):
        with open(os.path.join(SRC, "experimental", demo, "panel.html"), encoding="utf-8") as panel:
            zone = zone.replace(f"<!-- {demo} -->", illustrate_controls(panel.read()))
    zone = '<div id="previewContent" role="main" hidden>' + zone + '</div>'

    # The same markup serves standalone bookmarks, printing and in-place
    # navigation. A local classic script works even with file URL restrictions.
    guides = {}
    for slug, fname, title, group in PAGES:
        if slug not in bodies:
            continue
        article = (contents(slug, outlines[slug]) +
                   f'<main class="main page-{slug}" id="mainContent" tabindex="-1">' +
                   bodies[slug] + next_guide(slug, PAGES, bodies) +
                   (home_prompts if slug == "index" else ""))
        if slug == "settings":
            article, option_images = render_options(article)
        guides[fname] = {"slug": slug, "title": f"ACM Extended Wiki | {title}", "html": article + "</main>"}
    # Template fragments can parse fallback styles and images as live nodes.
    # Only standalone documents need their script-free alternative.
    fragments = {name: {"title": g["title"], "html": re.sub(r"<noscript>.*?</noscript>", "", g["html"], flags=re.S)}
                 for name, g in guides.items()}
    data = json.dumps(fragments, ensure_ascii=False, separators=(",", ":"))
    guides_url = shared("guides.js", "window.WikiGuides=" + data + ";")
    for slug, fname, title, group in PAGES:
        if fname not in guides:
            continue
        entry = page_entry
        if slug in redirects:
            targets = {}
            for target, anchors in redirects[slug].items():
                for anchor in anchors:
                    if (f'id="{anchor}"' not in bodies[target] or f'id="{anchor}"' in bodies[slug]
                            or anchor in targets):
                        raise ValueError(f"Invalid bookmark move: {slug}#{anchor} to {target}")
                    targets[anchor] = target + ".html"
            entry = ("if(location.hash){const moved=" + json.dumps(targets, separators=(",", ":")) +
                     ";const to=moved[location.hash.slice(1)];if(typeof to==='string')"
                     "location.replace(to+location.search+location.hash);}\n" + page_entry)
        page = (HEAD.format(title=guides[fname]["title"], css=style_url, runtime=runtime_url, guides=guides_url,
                            page_entry=entry, canonical=PUBLIC_URL + fname, default_palette=next(iter(PALETTES)))
                + masthead(slug, outlines) + "\n" + guides[fname]["html"].removesuffix("</main>")
                + FOOT.format(version=VERSION, built=built, runtime=runtime_url))
        page = page.replace("</main>", "</main>" + zone, 1)
        open(os.path.join(OUT, fname), "w", encoding="utf-8").write(page)

    open(os.path.join(OUT, ".nojekyll"), "w").write("")

    print(f"built {len(bodies)} page(s), {len(index)} search records, {len(TERMS)} glossary terms")
    print(f"copied {copied} image(s) from src/img to docs/img")

    # Every img/ reference must resolve, and every image should be used. A broken reference used to
    # ship as a silent 404 that only showed up on someone else's screen.
    have = {os.path.relpath(os.path.join(d, f), src_img).replace(os.sep, "/")
            for d, _, files in os.walk(src_img) for f in files}
    want = set(option_images)
    for slug, body in bodies.items():
        for m in re.finditer(r'(?:src|href)="img/([^"]+)"', body):
            want.add(m.group(1))
    for chrome in ("acme-favicon.png", "acme-logo.png", "stats-nerd.png", "discord-symbol.svg"):
        want.add(chrome)
    broken = sorted(want - have)
    unused = sorted(have - want)
    if broken:
        print("BROKEN IMAGE REFERENCES (add to src/img/): " + ", ".join(broken))
    if unused:
        print("images in src/img not referenced by any page: " + ", ".join(unused))
    if not broken:
        print(f"all {len(want)} image reference(s) resolve")

    if badterms:
        print("UNKNOWN GLOSSARY TERMS (add to src/glossary_terms.py):")
        for pg, t in badterms:
            print(f"  {pg}: {{{{{t}}}}}")
    if missing:
        print("no content file yet for: " + ", ".join(missing))


if __name__ == "__main__":
    build()
