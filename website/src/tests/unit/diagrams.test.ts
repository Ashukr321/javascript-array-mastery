// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getContent } from "@/lib/content";

const content = getContent();
const dir = path.join(content.root, "diagrams");
const read = (f: string) => fs.readFileSync(path.join(dir, f), "utf8");
const svg = (name: string, theme: string) =>
    `diagrams/svg/${name}.${theme}.svg`;

describe("diagrams", () => {
    it("has a light and a dark SVG for every diagram the docs and home page use", () => {
        const used = new Set(["mind-map"]); // home page
        for (const d of content.docs)
            for (const m of d.body.matchAll(
                /diagrams\/svg\/([\w-]+)\.(?:light|dark)\.svg/g,
            ))
                used.add(m[1]);
        expect(used.size).toBeGreaterThan(1);
        for (const name of used)
            for (const theme of ["light", "dark"])
                expect(content.assets).toContain(svg(name, theme));
    });

    it("links every site section from the mind map", () => {
        const links = read("mind-map.map.txt")
            .split("\n")
            .map((l) => l.split(" | ")[1]?.trim())
            .filter(Boolean);
        const built = ["light", "dark"].map((t) =>
            read(`svg/mind-map.${t}.svg`),
        );
        for (const c of content.categories) {
            const link = links.find((l) => c.docs.some((d) => d.href === l));
            expect(link, c.title).toBeDefined();
            for (const s of built) expect(s).toContain(`href="${link}"`);
        }
    });

    it("closes every cycle: the last arrow returns to the first step", () => {
        for (const f of fs
            .readdirSync(dir)
            .filter((f) => f.endsWith(".cycle.txt"))) {
            const s = read(`svg/${f.replace(".cycle.txt", ".light.svg")}`);
            const edges = [
                ...s.matchAll(
                    /data-edge-from="([^"]+)" data-edge-to="([^"]+)"/g,
                ),
            ];
            const nodes = [...s.matchAll(/data-node-id="([^"]+)"/g)].map(
                (m) => m[1],
            );
            expect(edges.length).toBe(nodes.length);
            expect(edges.at(-1)?.slice(1)).toEqual([nodes.at(-1), nodes[0]]);
        }
    });
});
