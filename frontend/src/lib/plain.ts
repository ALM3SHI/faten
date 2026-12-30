/**
 * A reply without emoji: the site draws its own pictures. A tick and a cross
 * carry meaning, so they stay as plain marks; code is left as it was written.
 */
const PICTURE = /(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F)(?:[\u{1F3FB}-\u{1F3FF}\uFE0F]|\u200D(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F?))*[ \t]?/gu;

export function withoutEmoji(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/✅|✔️/g, "✓").replace(/❌|✖️/g, "✗").replace(PICTURE, "")))
    .join("");
}
