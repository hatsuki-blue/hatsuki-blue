// Draws assets/header-{light,dark}.svg. Run after editing: node scripts/header.mjs
import { writeFileSync } from "node:fs";
import { line, sheet, text, textWidth, themes } from "./draw.mjs";

const NAME = "Hatsuki";
const CELLS = [
	["School", "National College of Technology"],
	["Location", "Japan"],
	["Fields", "Web, automation, systems"],
];

const [width, height] = [840, 300];
const edge = 12;
const blockTop = 224;

for (const [mode, theme] of Object.entries(themes)) {
	const size = 168;
	const left = 44;
	const baseline = 172;
	const right = width - edge;

	// Lettering guide lines: cap height, x-height and baseline
	const guides = [0.7, 0.511, 0].map((h) => line(edge, baseline - h * size, right, baseline - h * size, theme.faint, 1.5));

	// Title block: each column is as wide as its text needs, the last takes the rest
	const cells = [];
	let x = edge;
	CELLS.forEach(([label, value], i) => {
		if (i) cells.push(line(x, blockTop, x, height - edge, theme.line, 1.5));
		const inset = i ? 18 : left - edge;
		cells.push(text(label, x + inset, blockTop + 24, { size: 15, fill: theme.muted }));
		cells.push(text(value, x + inset, blockTop + 49, { size: 22, fill: theme.ink }));
		x += inset + textWidth(value, { size: 22 }) + 40;
	});

	writeFileSync(
		new URL(`../assets/header-${mode}.svg`, import.meta.url),
		sheet({
			width,
			height,
			theme,
			title: `${NAME}. ${CELLS.map((c) => c.join(": ")).join(", ")}`,
			body: [
				...guides,
				text(NAME, left - 10, baseline, { size, weight: 600, fill: theme.accent }),
				line(edge, blockTop, right, blockTop, theme.line, 1.5),
				...cells,
			],
		}),
	);
}
