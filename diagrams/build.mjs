// Turns the *.txt diagram sources in this folder into light and dark SVGs in ./svg.
//   *.flow.txt  -> Archify "lifecycle"      *.map.txt -> Archify "architecture" (mind map)
//   *.cycle.txt -> drawn here (Archify has no circular layout), styled with Archify's CSS.
// Usage: node diagrams/build.mjs <path-to-archify-checkout>   (Archify is not a dependency)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const here = import.meta.dirname;
const out = path.join(here, "svg");
const { JSDOM } = createRequire(path.join(here, "../website/package.json"))(
    "jsdom",
);

const repo = process.argv[2] ?? process.env.ARCHIFY_DIR;
const cli = repo && path.join(repo, "archify/bin/archify.mjs");
if (!cli || !fs.existsSync(cli)) {
    console.error(
        "Usage: node diagrams/build.mjs <archify-checkout>\n" +
            "  git clone --depth 1 https://github.com/tt-a1i/archify /tmp/archify",
    );
    process.exit(1);
}

const slug = (s) =>
    s
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
const esc = (s) =>
    s.replace(
        /[&<>"]/g,
        (c) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[c]};`,
    );

/** "title: X" header, then "Label | note" items and "A -> B | label" links. */
function parse(text) {
    const d = { title: "", items: [], links: [] };
    for (const raw of text.split("\n")) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const [head, note = ""] = line.split(/\s+\|\s+/);
        if (head.startsWith("title:")) d.title = head.slice(6).trim();
        else if (head.includes(" -> ")) {
            const [from, to] = head.split(" -> ").map((s) => slug(s));
            d.links.push({ from, to, label: note });
        } else d.items.push({ id: slug(head), label: head, note });
    }
    return d;
}

const lifecycle = ({ title, items, links }, name) => ({
    schema_version: 3,
    diagram_type: "lifecycle",
    meta: { title, output: `${name}.html` },
    mainPath: items.map((s) => s.id),
    states: items.map((s, i) => ({
        id: s.id,
        type: i === 0 ? "start" : "active",
        label: s.label,
        sublabel: s.note,
        step: String(i + 1).padStart(2, "0"),
    })),
    transitions: [
        ...items.slice(1).map((s, i) => ({ from: items[i].id, to: s.id })),
        ...links.map(({ from, to, label }) =>
            label ? { from, to, label } : { from, to },
        ),
    ],
});

// Root in the middle, sections split into a left and a right column.
const mindMap = ({ title, items }, name) => {
    const W = 200,
        H = 56,
        gapY = 24,
        colX = [40, 600],
        rootX = 320;
    const rows = Math.ceil(items.length / 2);
    const y = (r) => 40 + r * (H + gapY);
    const types = ["frontend", "backend", "database", "cloud"];
    return {
        schema_version: 1,
        diagram_type: "architecture",
        meta: { title, output: `${name}.html`, viewBox: [840, y(rows) + 16] },
        components: [
            {
                id: "root",
                type: "security",
                label: title,
                sublabel: `${items.length} sections`,
                pos: [rootX, y((rows - 1) / 2)],
                size: [W, H],
            },
            ...items.map((s, i) => ({
                id: s.id,
                type: types[Math.floor(i / 2) % types.length],
                label: s.label,
                href: `${s.id}.html`,
                pos: [colX[i % 2], y(Math.floor(i / 2))],
                size: [W, H],
            })),
        ],
        connections: items.map((s, i) => ({
            from: "root",
            to: s.id,
            fromSide: i % 2 ? "right" : "left",
            toSide: i % 2 ? "left" : "right",
        })),
    };
};

/** Steps clockwise from the top, arrows along the circle, cycle name in the middle. */
function cycleSvg({ title, items }, theme, style, background) {
    const n = items.length;
    if (n < 3 || n > 8) throw new Error(`a cycle needs 3–8 steps, got ${n}`);
    const W = 160,
        H = 56,
        R = n <= 4 ? 170 : 200,
        pad = 24;
    const cx = R + W / 2 + pad,
        cy = R + H / 2 + pad;
    const at = (deg) => [
        cx + R * Math.sin((deg * Math.PI) / 180),
        cy - R * Math.cos((deg * Math.PI) / 180),
    ];
    const angle = (i) => (360 / n) * i;
    const inside = (p, i) => {
        const [x, y] = at(angle(i));
        return (
            Math.abs(p[0] - x) <= W / 2 + 4 && Math.abs(p[1] - y) <= H / 2 + 4
        );
    };
    // First angle (searching from `from` towards `to`) where the circle leaves/enters box i.
    const edge = (from, to, i, want) => {
        let a = from,
            b = to;
        for (let k = 0; k < 40; k++) {
            const m = (a + b) / 2;
            if (inside(at(m), i) === want) a = m;
            else b = m;
        }
        return a;
    };
    const arrows = items.map((_, i) => {
        const j = (i + 1) % n;
        const a0 = angle(i),
            a1 = angle(i) + 360 / n;
        const s = edge(a0, a1, i, true),
            e = edge(a1, a0, j, true);
        const [x0, y0] = at(s),
            [x1, y1] = at(e);
        return `<path data-edge-from="${items[i].id}" data-edge-to="${items[j].id}" d="M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" class="a-emphasis" stroke-width="1.8" marker-end="url(#arrowhead-emphasis)"/>`;
    });
    const nodes = items.map((s, i) => {
        const [x, y] = at(angle(i));
        const kind = i === 0 ? "c-frontend" : "c-backend";
        return (
            `<g data-node-id="${s.id}"><rect x="${x - W / 2}" y="${y - H / 2}" width="${W}" height="${H}" rx="8" class="c-mask"/><rect x="${x - W / 2}" y="${y - H / 2}" width="${W}" height="${H}" rx="8" class="${kind}" stroke-width="1.5"/>` +
            `<text x="${x - W / 2 + 10}" y="${y - H / 2 + 13}" class="t-${kind.slice(2)}" font-size="8" font-weight="700">${String(i + 1).padStart(2, "0")}</text>` +
            `<text x="${x}" y="${y + 1}" class="t-primary" font-size="12" font-weight="600" text-anchor="middle">${esc(s.label)}</text>` +
            `<text x="${x}" y="${y + 17}" class="t-muted" font-size="9" text-anchor="middle">${esc(s.note)}</text></g>`
        );
    });
    const w = 2 * cx,
        h = 2 * cy;
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" lang="en" aria-labelledby="t d" data-preset="classic" data-theme="${theme}" xmlns="http://www.w3.org/2000/svg">
<title id="t">${esc(title)}</title>
<desc id="d">A cycle of ${n} steps: ${items.map((s) => esc(s.label)).join(", then ")}, then back to ${esc(items[0].label)}. Styled with Archify's CSS.</desc>
${style}<rect x="0" y="0" width="${w}" height="${h}" fill="${background}"/>
<defs><marker id="arrowhead-emphasis" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" class="m-emphasis"/></marker></defs>
${arrows.join("\n")}
${nodes.join("\n")}
<text x="${cx}" y="${cy + 4}" class="t-primary" font-size="13" font-weight="700" text-anchor="middle">${esc(title)}</text>
</svg>
`;
}

/** Drop CSS rules that match nothing (viewer-only states) and font subsets the text does not need. */
function prune(svg) {
    const dom = new JSDOM(svg, { contentType: "image/svg+xml" });
    const doc = dom.window.document;
    const style = doc.querySelector("style");
    if (!style) return svg;
    const css = style.textContent;
    const license = css.match(/\/\*[\s\S]*?\*\//)?.[0] ?? ""; // OFL notice must travel with the font
    const text = [...doc.querySelectorAll("text, title, desc")]
        .map((t) => t.textContent)
        .join("");
    const latinOnly = /^[\x00-\xff\u2000-\u206f]*$/.test(text);
    const faces = [
        ...css.matchAll(/\/\* ([\w-]+) \*\/\s*(@font-face\s*\{[^}]*\})/g),
    ]
        .filter(([, subset]) => !latinOnly || subset === "latin")
        .map((m) => m[2]);
    const kept = [];
    // SVG <style> has no CSSOM in jsdom, so parse the CSS in a scratch HTML document.
    const sheet = new JSDOM(
        `<style>${css.replace(/<!\[CDATA\[|\]\]>/g, "")}</style>`,
    ).window.document.querySelector("style").sheet;
    for (const rule of sheet.cssRules) {
        if (rule.type !== 1) continue; // @font-face handled above; no @media/@keyframes are needed in a static file
        let used = true;
        try {
            used = !!doc.querySelector(rule.selectorText);
        } catch {
            /* selector jsdom cannot evaluate: keep it */
        }
        if (used) kept.push(rule.cssText);
    }
    style.textContent = `\n${license}\n${faces.join("\n")}\n${kept.join("\n")}\n`;
    return `<?xml version="1.0" encoding="UTF-8"?>\n${doc.documentElement.outerHTML}\n`;
}

const archify = (type, json, dir) => {
    const src = path.join(dir, "in.json");
    fs.writeFileSync(src, JSON.stringify(json, null, 2));
    execFileSync(
        "node",
        [
            cli,
            "export-svg",
            type,
            src,
            path.join(dir, "out"),
            "--theme",
            "both",
        ],
        { stdio: "pipe" },
    );
    return {
        light: fs.readFileSync(path.join(dir, "out-light.svg"), "utf8"),
        dark: fs.readFileSync(path.join(dir, "out-dark.svg"), "utf8"),
    };
};

fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "archify-"));
const sources = fs
    .readdirSync(here)
    .filter((f) => f.endsWith(".txt"))
    .sort();
let reference; // an Archify export per theme, for the cycle's CSS and background
const cycles = [];
for (const file of sources) {
    const [name, kind] = file.split(".");
    const d = parse(fs.readFileSync(path.join(here, file), "utf8"));
    if (kind === "cycle") {
        cycles.push([name, d]);
        continue;
    }
    const svgs =
        kind === "flow"
            ? archify("lifecycle", lifecycle(d, name), tmp)
            : archify("architecture", mindMap(d, name), tmp);
    reference ??= svgs;
    for (const [theme, svg] of Object.entries(svgs)) {
        let s = svg;
        // The static export keeps the link element but drops its target: point each section at its page,
        // outside the <object>. Nodes also lose the viewer's "focus" button role, which does nothing here.
        if (kind === "map")
            for (const item of d.items)
                s = s.replace(
                    `<a class="archify-drilldown-link" data-archify-drilldown="1" aria-label="${item.label}">`,
                    `<a class="archify-drilldown-link" href="${item.note}" target="_top" aria-label="${item.label}">`,
                );
        s = s.replace(
            / tabindex="0" role="button" aria-label="Focus [^"]*" aria-pressed="false"/g,
            "",
        );
        fs.writeFileSync(path.join(out, `${name}.${theme}.svg`), prune(s));
    }
    console.log(`${file} -> svg/${name}.{light,dark}.svg`);
}
for (const [name, d] of cycles) {
    for (const theme of ["light", "dark"]) {
        const ref = reference[theme];
        const style = ref.match(/<style[\s\S]*?<\/style>/)[0];
        const bg = ref.match(/archify-bake-background[^>]*fill="([^"]+)"/)[1];
        fs.writeFileSync(
            path.join(out, `${name}.${theme}.svg`),
            prune(cycleSvg(d, theme, style, bg)),
        );
    }
    console.log(
        `${name}.cycle.txt -> svg/${name}.{light,dark}.svg (drawn by script)`,
    );
}
fs.rmSync(tmp, { recursive: true, force: true });
