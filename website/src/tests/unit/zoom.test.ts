import { describe, expect, it } from "vitest";
import { stepZoom, ZOOM } from "@/components/hooks";

describe("page zoom", () => {
    it("steps by 10%, stops at both limits and resets to 100%", () => {
        expect(stepZoom(100, 1)).toBe(110);
        expect(stepZoom(100, -1)).toBe(90);
        expect(stepZoom(ZOOM.max, 1)).toBe(160);
        expect(stepZoom(ZOOM.min, -1)).toBe(70);
        expect(stepZoom(140, 0)).toBe(100);
    });
});
