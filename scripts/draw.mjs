// Shared drawing helpers. Text is converted to outlines so every image looks
// the same on every device: images on GitHub cannot load web fonts.
import { readFileSync } from "node:fs";

const lettering = JSON.parse(readFileSync(new URL("./lettering.json", import.meta.url), "utf8"));

export const themes = {
	light: { ink: "#12386b", muted: "#4d6280", line: "#9db4d1", faint: "#d5e1f0", accent: "#2a69c4", sheet: "#ffffff" },
	dark: { ink: "#eaf2ff", muted: "#a3bbdb", line: "#3f689b", faint: "#1f4675", accent: "#6aa9f7", sheet: "#0c2747" },
};

const round = (n) => Math.round(n * 100) / 100;

// Outlines are stored on a grid of 1000 units per em, with y pointing down
function layout(string, size, weight) {
	const { glyphs, kerning } = lettering[weight];
	const chars = [...string].map((c) => (glyphs[c] ? c : "?"));
	let x = 0;
	const placed = chars.map((c, i) => {
		const at = x;
		x += glyphs[c][0] + (kerning[c + chars[i + 1]] ?? 0);
		return [at, glyphs[c][1]];
	});
	return { placed, width: (x * size) / 1000 };
}

export const textWidth = (string, { size, weight = 500 }) => layout(string, size, weight).width;

export function text(string, x, y, { size, fill, weight = 500, anchor = "start" }) {
	const { placed, width } = layout(string, size, weight);
	const left = x - { start: 0, middle: width / 2, end: width }[anchor];
	const paths = placed.filter(([, d]) => d).map(([at, d]) => `<path transform="translate(${at})" d="${d}"/>`);
	return `<g fill="${fill}" transform="translate(${round(left)} ${round(y)}) scale(${size / 1000})">${paths.join("")}</g>`;
}

export const line = (x1, y1, x2, y2, stroke, width = 1) =>
	`<path stroke="${stroke}" stroke-width="${width}" d="M${x1} ${y1}L${x2} ${y2}"/>`;

const escape = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

/** A drawing sheet: a border with centring marks on each side, as on a technical drawing. */
export function sheet({ width, height, theme, title, body }) {
	const [w, h, m] = [width, height, 12];
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" fill="none">
<title>${escape(title)}</title>
<rect width="${w}" height="${h}" rx="6" fill="${theme.sheet}"/>
<rect x="${m}" y="${m}" width="${w - 2 * m}" height="${h - 2 * m}" stroke="${theme.line}" stroke-width="1.5"/>
<path stroke="${theme.line}" stroke-width="1.5" d="M${w / 2} 0V${m}M${w / 2} ${h}V${h - m}M0 ${h / 2}H${m}M${w} ${h / 2}H${w - m}"/>
${body.join("\n")}
</svg>
`;
}
