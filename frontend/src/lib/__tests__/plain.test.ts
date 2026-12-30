import { describe, expect, it } from "vitest";
import { withoutEmoji } from "@/lib/plain";

describe("withoutEmoji", () => {
  it("drops pictures and the space after them", () => {
    expect(withoutEmoji("📄 المرجع: المادة 14")).toBe("المرجع: المادة 14");
    expect(withoutEmoji("هلا 👋🏽 كيف أساعدك؟")).toBe("هلا كيف أساعدك؟");
    expect(withoutEmoji("👨‍🎓 تخرجك")).toBe("تخرجك");
  });
  it("keeps what carries meaning, digits and code", () => {
    expect(withoutEmoji("✅ حضور، ❌ غياب")).toBe("✓ حضور، ✗ غياب");
    expect(withoutEmoji("1 + 2 = 3 * # ©")).toBe("1 + 2 = 3 * # ©");
    expect(withoutEmoji("```py\nprint('🎉')\n``` و `🎉`")).toBe("```py\nprint('🎉')\n``` و `🎉`");
  });
});
